# 我的圣诞树｜开发快照

记录日期：北京时间 2026-12-09。此目录只归档已有成果，未把独立原型合入网站入口，也未部署。原站源码基线：`50582fc`。

## 当前进度

| 任务 | 状态 | 证据与边界 |
|---|---|---|
| 00 开发基线与资产接口 | 已确认 | 两个网页入口均可启动；8 类擦霜逻辑测试通过。见 [资产接口](00-baseline-contract.md)。 |
| 01 房间灰盒与机位 | 有可编辑灰盒；路线待修 | [Blender 源文件](blender-01-draft/01-room.blend)、[GLB](blender-01-draft/01-room.glb)、[机位图](blender-01-draft/cameras.jpg) 和锚点已保存。这个文件里的侧门是**已淘汰**方案，不能视作最终进屋路径。 |
| 02 Three.js 擦霜与进屋 | 已确认，未并入网页 | [补丁](three-02-approved/90e9a7b.patch)、[离线 Git bundle](three-02-approved/package-02.bundle) 与[验收说明](three-02-approved/verification.md)；提交 `90e9a7b`。修复重看残影，鼠标和 Chromium 模拟触屏均通过约 750 ms 等待验证。安卓真机及正式 3D 集成未测。 |
| 04 室内镜头 | 未产出 | 已派发；额度中断，尚无可验收代码。 |
| 05 数据与访问权限 | 本地草稿，未验收 | [服务](data-05-draft/service.py)、[表结构](data-05-draft/schema.sql)、[测试](data-05-draft/tests/test_access.py) 为中断前保留的草稿；归档时 10 个本地单测通过，不代表生产权限、真实账号或网页集成已验证。未包含数据库、令牌或用户媒体。 |

## 视觉与下一步

- [室内定稿](visual/interior-approved.jpg)：暖暗白墙、胡桃木；书桌与窗台齐平，瘦长树／星与礼物为主景；保留角落壁炉、电视与独立唱片机矮桌。
- [厚霜开场](visual/opening-approved.jpg)：窗外向内看，大树影和星光隐约可见，背景两侧压暗。内外用同一个窗模型，细格条向里退。
- 最新决定：擦开足够面积、松手停约 750 ms 后，从**擦开的那块窗**穿入，掠过书桌上方再转向树，不走侧门。下一步先修正并复验 01，再集成 04；03 精模未开始。05 继续完成接口验证与交接，按任务逐项给用户确认。
- [开发计划与验收标准](https://chatgpt.com/space/page_5028a9195ee48191894625312b846e22)

## 离线复验

- 02：`git clone --branch package/02-frost three-02-approved/package-02.bundle frost-02`，进入后运行 `node tests/frost-timing.cjs`。
- 05 草稿：在此目录运行 `python -m unittest discover -s data-05-draft/tests -v`。

