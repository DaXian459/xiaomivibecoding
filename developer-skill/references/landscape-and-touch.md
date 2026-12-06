# 横屏作品与触摸手势

手机容器锁定竖屏，玩家转动手机不会进入横屏；页面只显示“请横屏游玩”时，玩家无法继续。必须横屏的作品使用竖屏横置，所有作品的拖动手势都要声明 `touch-action`。

## 横屏作品：竖屏横置

1. 把 `assets/landscape-shim.js` 复制到运行包，在所有应用脚本之前同步引入（不要 async、defer 或 type=module）：

   ```html
   <script src="landscape-shim.js"></script>
   ```

   可选配置，放在引入之前：`window.LANDSCAPE_SHIM = { root: 'body', maxWidth: 760, direction: 'cw', flipButton: true, flipPosition: 'br' };`。
2. 生效条件：真实视口为竖屏，且宽度 `<= 760px`。PAD、PC 和真正的横屏下不介入。
3. 生效后垫片会：
   - 把根容器（默认 `body`）旋转 90°，宽高互换，应用按横屏布局；
   - 让 `innerWidth/innerHeight`、`documentElement.clientWidth/Height`、`visualViewport` 返回旋转后的值，并触发 `resize`；
   - 让 `getBoundingClientRect` 和指针、触摸事件的 `clientX/clientY/pageX/pageY/movementX/movementY` 换算到横屏坐标系，画布引擎（Godot、Unity、Phaser、three.js）无需改动输入代码；
   - 给 `<html>` 加 `ls-rotated` 类，设置 `--ls-safe-left`、`--ls-safe-right`、`--ls-vw`、`--ls-vh`；
   - 提供“翻转”按钮，在顺时针和逆时针之间切换。容器锁竖屏，页面读不到真实朝向，所以由玩家自己翻转。
4. 应用自己要改的地方：
   - “请横屏”提示层只在未旋转时显示：`html:not(.ls-rotated) #rotate { … }`，同时隐藏画布的规则也要加同样的限定。
   - 手机端宿主顶部 64px~76px 的按钮条旋转后落在应用的**左侧**（逆时针时在右侧）。HUD、摇杆、关闭键用 `padding-left: var(--ls-safe-left)` 和 `padding-right: var(--ls-safe-right)` 避让，不再用顶部避让。
   - 旋转后用 `var(--ls-vw)`、`var(--ls-vh)` 代替 `vw/vh/dvh`；CSS 媒体查询（`orientation`、`vw`）不受垫片影响。
   - 所有 `position: fixed` 元素放在根容器内，否则不会被旋转。
5. 不要自己调用 `requestFullscreen` 或 `screen.orientation.lock`，容器统一管理，调用不会生效。

限制：不处理 `screen.width/height` 与 `screen.orientation`；旋转方向在会话内记住，不读取真实朝向。

## 拖动手势：touch-action

摇杆、拖动视角、拖拽物体等用 `pointermove` 或 `touchmove` 的手势，所在页面必须声明：

```css
html, body, canvas { touch-action: none; }
```

不声明时，手机浏览器会把拖动当成页面平移，几帧后触发 `pointercancel`，摇杆归零、视角停止，表现为“竖屏手机上无法移动”。只给按钮设置 `touch-action: none` 不够，手势起点往往落在画布或空白区域。

文字测试、工具类页面需要滚动和文本选择时，只给相关的交互区域设置，不要全局关闭。

## 自检

- 竖屏手机（390×844）上长按并拖动摇杆，不出现 `pointercancel`，摇杆跟手。
- 横屏作品：竖屏下页面被旋转铺满，没有“请横屏”遮罩；点击和拖动落点与手指位置一致；翻转按钮可用；HUD 不被宿主按钮条遮挡。

