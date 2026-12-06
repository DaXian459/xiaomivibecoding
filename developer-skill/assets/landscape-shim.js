/*!
 * landscape-shim.js  v0.1
 * 手机容器锁竖屏时，让必须横屏的互动应用"竖屏横置"。
 *
 * 用法：在应用任何脚本之前引入，同步加载，不要 async / defer / type=module。
 *   <script src="landscape-shim.js"></script>
 *   可选配置（放在它前面）：
 *   <script>window.LANDSCAPE_SHIM = { root: 'body', maxWidth: 760, direction: 'cw', flipButton: true };</script>
 *
 * 生效条件：真实视口为竖屏，且视口宽度 <= maxWidth。PAD/PC 或真正的横屏下完全不介入。
 *
 * 生效后：
 *   1. root 被旋转 90°，尺寸为 (真实高 x 真实宽)，应用按横屏布局。
 *   2. window.innerWidth/innerHeight、documentElement.clientWidth/Height、visualViewport.width/height
 *      返回旋转后的值，并触发 resize。
 *   3. getBoundingClientRect/getClientRects、MouseEvent/Touch 的 clientX/clientY/pageX/pageY/
 *      offsetX/offsetY/movementX/movementY 换算到"横屏坐标系"，画布引擎无需改动。
 *   4. <html> 加 class "ls-rotated"，并设置 CSS 变量：
 *        --ls-safe-left / --ls-safe-right  宿主顶部按钮条旋转后占据的那一侧，应用的 UI 要避让。
 *        --ls-vw / --ls-vh                 旋转后的 1% 宽 / 1% 高（px）。
 *      旋转后请用它们代替 vw / vh / dvh。
 *   5. 右下角提供"翻转"按钮，旋转方向在 cw / ccw 间切换（会记在 sessionStorage）。
 *
 * 限制：
 *   - CSS 媒体查询（orientation / vw / vh）不受影响，"请横屏"遮罩请改成 html:not(.ls-rotated) 才显示。
 *   - screen.width/height、screen.orientation 不处理。
 *   - 位置的 position: fixed 元素放在 root 之外时不会被旋转，请都放在 root 内。
 */
(function () {
  'use strict';
  var cfg = window.LANDSCAPE_SHIM || {};
  var rootSel = cfg.root || 'body';
  var maxWidth = cfg.maxWidth == null ? 760 : cfg.maxWidth;
  var flipButton = cfg.flipButton !== false;
  var flipSide = cfg.flipPosition === 'bl' ? 'left' : 'right';
  var KEY = '__landscape_shim_dir';
  var direction = cfg.direction === 'ccw' ? 'ccw' : 'cw';
  try { direction = sessionStorage.getItem(KEY) || direction; } catch (e) {}

  var active = false;
  var realW = 0;
  var realH = 0;
  var root = null;
  var button = null;

  var nativeInnerW = Object.getOwnPropertyDescriptor(window, 'innerWidth');
  var nativeInnerH = Object.getOwnPropertyDescriptor(window, 'innerHeight');
  function readW() { return nativeInnerW ? nativeInnerW.get.call(window) : window.innerWidth; }
  function readH() { return nativeInnerH ? nativeInnerH.get.call(window) : window.innerHeight; }

  function toGame(x, y) {
    return direction === 'cw' ? { x: y, y: realW - x } : { x: realH - y, y: x };
  }
  function dirDelta(dx, dy) {
    return direction === 'cw' ? { x: dy, y: -dx } : { x: -dy, y: dx };
  }

  function defineGetter(proto, name, make) {
    var desc = Object.getOwnPropertyDescriptor(proto, name);
    if (!desc || !desc.get) return;
    var original = desc.get;
    Object.defineProperty(proto, name, {
      configurable: true,
      enumerable: desc.enumerable,
      get: function () { return make(original, this); }
    });
  }

  function patchPointerClass(proto) {
    if (!proto) return;
    function raw(name) {
      var desc = Object.getOwnPropertyDescriptor(proto, name);
      return desc && desc.get;
    }
    function patchPair(nameX, nameY, mapper) {
      var getX = raw(nameX);
      var getY = raw(nameY);
      if (!getX || !getY) return;
      var desc = { configurable: true, enumerable: true };
      Object.defineProperty(proto, nameX, Object.assign({
        get: function () {
          return active ? mapper(getX.call(this), getY.call(this)).x : getX.call(this);
        }
      }, desc));
      Object.defineProperty(proto, nameY, Object.assign({
        get: function () {
          return active ? mapper(getX.call(this), getY.call(this)).y : getY.call(this);
        }
      }, desc));
    }
    patchPair('clientX', 'clientY', toGame);
    patchPair('pageX', 'pageY', toGame);
    patchPair('x', 'y', toGame);
    patchPair('movementX', 'movementY', dirDelta);
  }

  function mapRect(rect) {
    if (!active) return rect;
    var a = toGame(rect.left, rect.top);
    var b = toGame(rect.right, rect.bottom);
    var left = Math.min(a.x, b.x);
    var top = Math.min(a.y, b.y);
    var width = Math.abs(a.x - b.x);
    var height = Math.abs(a.y - b.y);
    return new DOMRect(left, top, width, height);
  }

  var nativeRect = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function () {
    return mapRect(nativeRect.call(this));
  };
  var nativeRects = Element.prototype.getClientRects;
  Element.prototype.getClientRects = function () {
    var list = nativeRects.call(this);
    if (!active) return list;
    return Array.prototype.map.call(list, mapRect);
  };

  patchPointerClass(window.MouseEvent && MouseEvent.prototype);
  patchPointerClass(window.Touch && Touch.prototype);

  function defineWindowGetter(name, nativeDesc, rotatedValue) {
    Object.defineProperty(window, name, {
      configurable: true,
      get: function () {
        var real = nativeDesc ? nativeDesc.get.call(window) : 0;
        return active ? rotatedValue() : real;
      }
    });
  }
  defineWindowGetter('innerWidth', nativeInnerW, function () { return realH; });
  defineWindowGetter('innerHeight', nativeInnerH, function () { return realW; });

  [['clientWidth', function () { return realH; }], ['clientHeight', function () { return realW; }]].forEach(function (item) {
    defineGetter(Element.prototype, item[0], function (get, self) {
      var value = get.call(self);
      return active && self === document.documentElement ? item[1]() : value;
    });
  });
  if (window.VisualViewport) {
    [['width', function () { return realH; }], ['height', function () { return realW; }]].forEach(function (item) {
      defineGetter(VisualViewport.prototype, item[0], function (get, self) {
        var value = get.call(self);
        return active ? item[1]() : value;
      });
    });
  }

  function insetPx() {
    return Math.max(64, Math.min(realW * 0.165, 76));
  }

  var styleKeys = ['position', 'left', 'top', 'width', 'height', 'margin', 'overflow', 'transformOrigin', 'transform'];
  var savedStyle = null;

  function applyRoot() {
    var s = root.style;
    s.position = 'fixed';
    s.margin = '0';
    s.overflow = 'hidden';
    s.width = realH + 'px';
    s.height = realW + 'px';
    s.top = '0px';
    s.transformOrigin = '0 0';
    if (direction === 'cw') {
      s.left = realW + 'px';
      s.transform = 'rotate(90deg)';
    } else {
      s.left = '0px';
      s.top = realH + 'px';
      s.transform = 'rotate(-90deg)';
    }
    var html = document.documentElement.style;
    var inset = insetPx() + 'px';
    html.setProperty('--ls-safe-left', direction === 'cw' ? inset : '0px');
    html.setProperty('--ls-safe-right', direction === 'ccw' ? inset : '0px');
    html.setProperty('--ls-vw', realH / 100 + 'px');
    html.setProperty('--ls-vh', realW / 100 + 'px');
  }

  function restoreRoot() {
    if (savedStyle) styleKeys.forEach(function (key) { root.style[key] = savedStyle[key]; });
    var html = document.documentElement.style;
    ['--ls-safe-left', '--ls-safe-right', '--ls-vw', '--ls-vh'].forEach(function (name) { html.removeProperty(name); });
  }

  function ensureButton() {
    if (!flipButton || button) return;
    button = document.createElement('button');
    button.type = 'button';
    button.textContent = '\u21BB \u7FFB\u8F6C';
    button.setAttribute('aria-label', '\u7FFB\u8F6C\u5C4F\u5E55\u65B9\u5411');
    button.style.cssText = 'position:fixed;z-index:2147483647;' + flipSide + ':12px;bottom:12px;padding:6px 12px;border:0;border-radius:16px;background:rgba(0,0,0,.45);color:#fff;font:12px system-ui,sans-serif;touch-action:manipulation';
    button.addEventListener('click', function (event) {
      event.stopPropagation();
      direction = direction === 'cw' ? 'ccw' : 'cw';
      try { sessionStorage.setItem(KEY, direction); } catch (e) {}
      refresh(true);
    });
    document.documentElement.appendChild(button);
  }

  function refresh(force) {
    realW = readW();
    realH = readH();
    var shouldActive = realH > realW && realW <= maxWidth;
    var changed = shouldActive !== active || force;
    if (!root) {
      root = document.querySelector(rootSel);
      if (!root) return;
      savedStyle = {};
      styleKeys.forEach(function (key) { savedStyle[key] = root.style[key]; });
    }
    active = shouldActive;
    document.documentElement.classList.toggle('ls-rotated', active);
    if (active) {
      applyRoot();
      ensureButton();
      if (button) button.style.display = '';
    } else {
      restoreRoot();
      if (button) button.style.display = 'none';
    }
    if (changed) window.dispatchEvent(new Event('resize'));
  }

  window.addEventListener('resize', function (event) {
    if (event.__ls) return;
    var w = readW();
    var h = readH();
    if (w !== realW || h !== realH) refresh(false);
  }, true);
  window.addEventListener('orientationchange', function () { refresh(false); });

  window.__landscapeShim = {
    get active() { return active; },
    get direction() { return direction; },
    refresh: function () { refresh(true); }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { refresh(false); });
  } else {
    refresh(false);
  }
})();

