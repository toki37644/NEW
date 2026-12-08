# 给你一棵圣诞树

一个无构建步骤的 Three.js 圣诞房间原型。仓库只包含目前已经实现的功能。

- `/`：可拖动视角的 3D 客厅。点击或拖动托盘上的挂饰可挂到树上并依次点亮树灯。
- `/frost/`：从窗外擦开霜面；擦开足够面积后，先松手并停 750 毫秒，镜头才进入房间。继续擦会重新等待。
- `tests/frost-timing.cjs`：擦拭期间不进屋、松手延时、再次擦拭、手势取消与跳过入口的回归测试。

## 本地预览

```sh
python -m http.server 8000 --directory dist
```

浏览器访问 http://localhost:8000/ 或 http://localhost:8000/frost/。需要支持 WebGL 2 的浏览器。不要双击 HTML 用 file:// 打开。

## 运行测试

```sh
node tests/frost-timing.cjs
```

Three.js r180 随源码提供，第三方许可证见 `dist/vendor/THREE-LICENSE.txt`。当前不包含多人房间、祝福卡、交换礼物、音乐切换或导出功能。
