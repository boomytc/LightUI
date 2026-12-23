# Study Catalog

Generated from `studies/*/study.json`. Edit the JSON, then run `make catalog`.
`make catalog-check` fails when this file or the README catalog markers drift.

The lab at `products/lab` discovers the same files with `import.meta.glob`.
Category chips read `category` on each study. Do not keep a second registry.

| Slug | Category | Idea | Status | Created | Updated |
| --- | --- | --- | --- | --- | --- |
| [transient-stage](../studies/transient-stage/) | craft | 情感反馈借用既有留白，不推开布局、不常驻成背景；分层错时入场、边界软裁切、连切即抢占，约 2 秒后归还净空，降动效时直返语义。 | active | 2026-12-23 | 2026-12-23 |
| [event-timeline](../studies/event-timeline/) | feedback | 时间轴记录何时发生了什么；播放只控制展示，不代表业务进度。日期、节点和最新标记各司其职。 | active | 2026-10-21 | 2026-10-21 |
| [overflow-trace](../studies/overflow-trace/) | craft | 横向溢出先测越界元素。隐藏滚动条不会修好宽度、收缩和断行约束。 | active | 2026-10-21 | 2026-10-21 |
| [align-craft](../studies/align-craft/) | craft | 对齐不是看起来正。先问对齐的是文字基线、画面焦点、数位还是盒子。间距用 gap，贴边用帽高，定位用 inset，金额用等宽，列表用两端扫读。 | active | 2026-08-23 | 2026-10-21 |
| [assistant-chrome](../studies/assistant-chrome/) | layout | 助手不是默认整页聊天。先定它住在对话、侧栏、插件、浮层、画布，还是看不见。 | active | 2026-08-23 | 2026-10-21 |
| [carousel-taxonomy](../studies/carousel-taxonomy/) | feedback | 一组画面只说了会换。先定是平移、淡入、木马、叠卡、翻页、手风琴、360 还是视差。 | active | 2026-08-23 | 2026-10-21 |
| [dashboard-layers](../studies/dashboard-layers/) | layout | 看板该从结果往下钻。一盘端上 KPI、图、表，扫得到皮，钻不到因。 | active | 2026-08-23 | 2026-10-21 |
| [layout-taxonomy](../studies/layout-taxonomy/) | layout | 「做个页面」只说了有块。先定是单栏、落地、瀑布、全屏、分栏、仪表盘还是模块拼贴。 | active | 2026-08-23 | 2026-10-21 |
| [notify-taxonomy](../studies/notify-taxonomy/) | feedback | 报一条消息只说了要出声。先定打断到哪一档：瞄一眼、自动消失、还能撤销、留档、还是必须处理。 | active | 2026-08-23 | 2026-10-21 |
| [tab-taxonomy](../studies/tab-taxonomy/) | controls | 一排标签只说了能切。先定选中态是短线、连上面板、步骤三态、轨道滑块、叠纸，还是缩略图本身。 | active | 2026-08-23 | 2026-10-21 |
| [transcript-stream](../studies/transcript-stream/) | layout | 实时多说话人转录流不应粗暴全量重绘；在会前声纹抽屉预先建档，在会中以打字机平滑追加字词、解决后验换名与重叠抢话碰撞，并在会后无缝跃迁至双栏时间轴与结构化纪要。 | active | 2026-09-26 | 2026-09-26 |
| [table-taxonomy](../studies/table-taxonomy/) | controls | 记录表先问找、看、改落在哪一层。筛在这一列的表头，条件留在上方；表头钉在表自己的滚动区，名称列不能藏；一行只露出查看；有勾选，批量条才换掉搜索。 | active | 2026-09-22 | 2026-09-23 |
| [picker-taxonomy](../studies/picker-taxonomy/) | controls | 「做个选择器」只说了能点。先定选的是一个刻度、一段区间、按步加减、逐级路径，还是一段日期：尺子松手对齐，双端不交叉，下限禁用，换上级清空下级，止晚于起。 | active | 2026-09-20 | 2026-09-20 |
| [wheel-picker](../studies/wheel-picker/) | pointer | 有序离散数据或时间刻度，不要弹虚拟键盘也不要展开60项长列表。上下拨动连续滑动，松手依据滚动吸附中央基准线，离基准线越远透明度与尺寸沿圆柱面几何递减。 | active | 2026-09-09 | 2026-09-20 |
| [control-taxonomy](../studies/control-taxonomy/) | controls | 「做个输入框」只说了能填。先定是自己填一行或一段，还是从答案里选：可见比较、短列表、边搜边选，或同时多个。 | active | 2026-08-23 | 2026-09-20 |
| [dropdown-taxonomy](../studies/dropdown-taxonomy/) | controls | 往下展开只是外观。先定提交的是一个值、一组、一条路径，还是一次动作。 | active | 2026-08-15 | 2026-09-20 |
| [empty-taxonomy](../studies/empty-taxonomy/) | feedback | 空状态不要一律「暂无数据 + 一个按钮」。先判断为什么空：创建给入口，搜索改关键词，筛选改条件，失败可重试并保留原列表，完成给反馈不要再催。 | active | 2026-09-16 | 2026-09-16 |
| [pending-taxonomy](../studies/pending-taxonomy/) | feedback | 内容还没到，屏幕上该留什么？骨架占布局位子；空状态给人话和下一步；壳未知时整页遮罩。不要转圈，不要假进度条。 | active | 2026-08-23 | 2026-09-16 |
| [cone-reveal](../studies/cone-reveal/) | pointer | 密文不该整段亮出来。指针从固定原点射出锥光，只有落在锥内的字形变成明文，锥外仍是圆点。 | active | 2026-09-15 | 2026-09-15 |
| [cursor-spring](../studies/cursor-spring/) | pointer | 网络只能丢稀疏坐标，协作光标如何平滑跟手？解耦网络采样与屏幕刷新，用二阶弹簧半隐式欧拉积分重建自然惯性与微过冲。 | active | 2026-09-15 | 2026-09-15 |
| [sling-throw](../studies/sling-throw/) | pointer | 沿轨道调值时，离轨不该被夹回一维。拉过离轨阈值，松手按抛体落点改值。 | active | 2026-09-15 | 2026-09-15 |
| [slide-confirm](../studies/slide-confirm/) | pointer | 高危不可逆操作，如何用连续物理位移杜绝误触疲劳？滑动确认强制用户执行一段具有明确矢量方向的物理行程，未达阈值松手弹性回退，超过判定阈值才完成破坏性承诺。 | active | 2026-09-14 | 2026-09-14 |
| [sheet-snap](../studies/sheet-snap/) | pointer | 多档抽屉不是简单的二元开合。拖动时全量跟手并带越界阻尼，松手依据位移与速度综合裁定落入哪个离散档位。 | active | 2026-09-09 | 2026-09-11 |
| [swipe-action](../studies/swipe-action/) | pointer | 列表行向左侧滑时，8px 矢量消歧区分纵向滚动与横向侧滑；释放时依据位移与阻尼裁定回弹、吸附露出快捷操作，或超过深滑阈值直接全滑提交删除。 | active | 2026-09-09 | 2026-09-11 |
| [touch-context](../studies/touch-context/) | pointer | 触控长按不是简单弹窗。原地按住约 460ms 且位移在 10px 容差内触发；位移超标立即销毁定时器让路给滚动；菜单紧贴触控点就近浮现并在视口边界自动翻转避让。 | active | 2026-09-09 | 2026-09-11 |
| [group-taxonomy](../studies/group-taxonomy/) | layout | 信息块分组不是默认套卡片。卡片只装真正独立的对象，关系才是分组的答案。 | active | 2026-09-02 | 2026-09-11 |
| [path-morph](../studies/path-morph/) | craft | 矢量路径变形。2D Procrustes 相似分解求解旋转与缩放，极坐标插值杜绝弦长塌陷，角点锚定保证静止态保真。 | active | 2026-08-31 | 2026-09-11 |
| [confirm-taxonomy](../studies/confirm-taxonomy/) | feedback | 二次确认不是一律弹窗。打断程度与认知摩擦，必须与后果的不可逆性及影响范围严格成正比。 | active | 2026-08-30 | 2026-09-11 |
| [locator-taxonomy](../studies/locator-taxonomy/) | layout | 页面变长时只是滚动更多。真正要先定的是意图：是连续阅读、结构跳转、折叠展开，还是行内检索与筛选。 | active | 2026-08-30 | 2026-09-11 |
| [optimistic-rollback](../studies/optimistic-rollback/) | feedback | 点完这一击，界面是等网络回执还是立即改？成功是默认路径，UI 先行响应；若网络失败，根据快照原位回滚并说明原因；不可逆高风险操作禁止乐观更新。 | active | 2026-08-28 | 2026-09-11 |
| [press-select](../studies/press-select/) | pointer | 列表中这一按，是直接打开还是激活批量选择？单击默认打开；按住超 480ms 且位移在容差内激活选择模式；滑动则立即注销长按转为滚动。 | active | 2026-08-28 | 2026-09-11 |
| [pull-refresh](../studies/pull-refresh/) | pointer | 下拉手势何时接管滚动、何时提交刷新？顶边且向下才接管；位移应用阻尼并设上限；松手超阈值才提交刷新，未达阈值弹性复位。 | active | 2026-08-28 | 2026-09-11 |
| [fill-taxonomy](../studies/fill-taxonomy/) | controls | 「做个表单」只说了有格子。先定填写前、填写中、提交后这一栏该交代什么：标签常在、必填先标、错在栏下能改、成功带下一步。 | active | 2026-08-26 | 2026-09-11 |
| [bm25-explain](../studies/bm25-explain/) | craft | 检索排序不是黑盒总分。先定稀疏与向量的分数不可直接相加，再把得分拆解为词频饱和与篇幅惩罚。 | active | 2026-08-25 | 2026-09-11 |
| [chart-read](../studies/chart-read/) | pointer | 图画好之后，这一手是读数、过滤还是改窗口。选图种是另一问；看板层递也是另一问。 | active | 2026-08-25 | 2026-09-11 |
| [container-morph](../studies/container-morph/) | craft | 同一入口连续变形。先定改宽、高、圆角还是排版；停在展开态，或沿原路收回——内容先走，容器后收。 | active | 2026-08-25 | 2026-09-11 |
| [drag-commit](../studies/drag-commit/) | pointer | 同一抓取手势，松手提交的不是同一种结果。先定是新顺序、一次接收、跨组转移，还是无效回弹。 | active | 2026-08-25 | 2026-09-11 |
| [expand-inflow](../studies/expand-inflow/) | layout | 多出来的内容先问撑开文档流还是盖一层。互斥还是独立，是流里的第二问。不要把抽屉再做一遍。 | active | 2026-08-25 | 2026-09-11 |
| [guide-interrupt](../studies/guide-interrupt/) | feedback | 教学不是弹窗，也不是一条提示。先定何时出现、钉在谁身上、靠什么推进、结束后还挡不挡。 | active | 2026-08-25 | 2026-09-11 |
| [page-append](../studies/page-append/) | layout | 一批记录先问整页替换还是末尾追加。翻页会丢掉上一页并回到顶部；追加只增加 visibleCount，旧节点不卸。 | active | 2026-08-25 | 2026-09-11 |
| [scroll-chrome](../studies/scroll-chrome/) | pointer | 滚动提示是开场邀请，还是位置轨道？先定报什么。邀请只在顶上；轨道点的是比例，不是章节。 | active | 2026-08-24 | 2026-09-11 |
| [border-beam](../studies/border-beam/) | craft | 高光沿圆角边框绕行，不要铺满卡片。内层实心底，外层透明边框叠光束。品牌强调色，不要彩虹。 | active | 2026-08-23 | 2026-09-11 |
| [button-taxonomy](../studies/button-taxonomy/) | controls | 「做个按钮」只说了能点。先定这一区的主操作、次操作还是弱操作，一区只能有一个面状。 | active | 2026-08-23 | 2026-09-11 |
| [chart-taxonomy](../studies/chart-taxonomy/) | craft | 「做个图表」只说了有数。先定要看变化、大小、占比、关系、流程还是能力，再选痕迹。 | active | 2026-08-23 | 2026-09-11 |
| [hero-taxonomy](../studies/hero-taxonomy/) | layout | 「做个高级首屏」只说了要花哨。先定第一眼回答什么：能解决什么、你是谁、为什么现在、卖什么、发生了什么、能学到什么、能帮我做什么，还是谁在这里。 | active | 2026-08-23 | 2026-09-11 |
| [login-taxonomy](../studies/login-taxonomy/) | layout | 「做个登录页」只说了有表单。先定是居中卡片、左右分栏、沉浸背景、角色入口，还是分步。 | active | 2026-08-23 | 2026-09-11 |
| [overlay-taxonomy](../studies/overlay-taxonomy/) | feedback | 浮在页面上只是外观。先定打不打断当前任务，以及是否贴着触发点。 | active | 2026-08-23 | 2026-09-11 |
| [progress-taxonomy](../studies/progress-taxonomy/) | feedback | 转圈只说了在等。先定进度能不能算：能算就走到 100 停住；不能算就循环，不要假百分比。 | active | 2026-08-23 | 2026-09-11 |
| [recall-grade](../studies/recall-grade/) | feedback | 翻开之后提交的是记得程度，用来排下次间隔。不是滑走下一张，也不是确认弹窗。 | active | 2026-08-23 | 2026-09-11 |
| [timer-taxonomy](../studies/timer-taxonomy/) | feedback | 这一段时间是正数累计，还是倒数专注？先定会话的方向。累计没有上限；专注到 0 自己停住，不要变成负数，也不要弹一条 toast。 | active | 2026-08-23 | 2026-09-11 |
| [validation-taxonomy](../studies/validation-taxonomy/) | controls | 「做个表单校验」只说了会报错。先定是失焦就说、这一栏立刻说，还是提交时一次说完。 | active | 2026-08-23 | 2026-09-11 |
| [glyph-sweep](../studies/glyph-sweep/) | craft | 扫光跟字形走。光带宽度用 ch，时长等于字数乘每字秒数，不要去扫整块盒子。 | active | 2026-08-21 | 2026-09-11 |
| [inverted-notch](../studies/inverted-notch/) | craft | 内凹角该在父级挖孔。同色补丁缝回去，背景一变缝就露馅。 | active | 2026-08-21 | 2026-09-11 |
| [look-quantize](../studies/look-quantize/) | pointer | 指针偏了，视线落到图集格子。半径里平滑，格子外夹紧，眨眼走另一行。 | active | 2026-08-21 | 2026-09-11 |
| [intent-cascade](../studies/intent-cascade/) | pointer | 斜着滑进子菜单时，途经的项不该抢走展开。 | active | 2026-08-15 | 2026-09-11 |
| [nav-taxonomy](../studies/nav-taxonomy/) | layout | 一排链接只说了有入口。先定住在哪、怎么开、滚的时候干什么。 | active | 2026-08-15 | 2026-09-11 |
| [sidebar-taxonomy](../studies/sidebar-taxonomy/) | layout | 靠左只是外观。先定占不占位，展开改的是宽度还是图层。 | active | 2026-08-15 | 2026-09-11 |
| [render-route](../studies/render-route/) | feedback | 同一轮回答在纯文本、契约组件和 iframe 沙盒里各长什么样；名字或 props 不合法时宿主在原位报错，半截 JSON 先等闭合。 | draft | 2026-10-13 | 2026-10-13 |
| [sandbox-bridge](../studies/sandbox-bridge/) | craft | 宿主按固定字段顺序接住沙盒流：样式没写完前只留占位，高度只采用沙盒报上来且被钳制的数字，回传只放行校验过的 sendPrompt 与 openLink。 | draft | 2026-10-13 | 2026-10-13 |

## Questions

Each study answers one question (`asks`). Edges live on the study as `links`.

- **瞬态留白舞台** (`transient-stage`) — 状态切换的情感反馈，该常驻装饰、弹窗打断，还是借留白分层瞬现后归还净空？
- **事件时间轴** (`event-timeline`) — 这一条线记录历史事件，还是表示任务完成步骤？
- **溢出定位** (`overflow-trace`) — 是谁越过容器边界，隐藏还是修好约束？
- **对齐** (`align-craft`) — 对齐的是基线、焦点、数位，还是盒子？
- **助手** (`assistant-chrome`) — 助手住在对话、侧栏、插件、浮层、画布，还是看不见？
- **轮播** (`carousel-taxonomy`) — 这一组画面怎么切？
- **层递** (`dashboard-layers`) — 看板从结果往下钻，还是一盘端上来？
- **布局** (`layout-taxonomy`) — 这一页的骨架是哪一种？
- **提示** (`notify-taxonomy`) — 这条提示该打断到哪一档？
- **页签** (`tab-taxonomy`) — 这一排标签，选中态是哪种模型？
- **转录流** (`transcript-stream`) — 实时多说话人转录流如何平滑处理增量打字、声纹后验认人与重叠抢话？
- **记录表** (`table-taxonomy`) — 找、看、改，分别落在记录表的哪一层？
- **选控** (`picker-taxonomy`) — 这一次是选一个刻度、一段区间、按步加减、逐级路径，还是一段日期？
- **滚轮选择器** (`wheel-picker`) — 有序固定选项或时间刻度，这一格是用键盘输入、长列表展开，还是滚轮对齐基准线？
- **控件** (`control-taxonomy`) — 这一格是自己填还是从答案里选？
- **下拉框** (`dropdown-taxonomy`) — 往下展开的面板提交什么？
- **空白** (`empty-taxonomy`) — 空白为什么空，该给入口、改关键词、改条件、重试，还是只给完成反馈？
- **等待** (`pending-taxonomy`) — 内容还没到，屏幕上该留什么？
- **锥光揭密** (`cone-reveal`) — 密文该整段揭开，还是只让锥光碰到的字形现身？
- **协作光标** (`cursor-spring`) — 网络只能丢稀疏坐标，协作光标如何平滑跟手？
- **弹弓抛掷** (`sling-throw`) — 沿轨道调值时，离轨该夹回一维，还是变成弹弓按落点改值？
- **滑动确认** (`slide-confirm`) — 高危不可逆操作，如何用连续物理位移杜绝误触疲劳？
- **抽屉吸附** (`sheet-snap`) — 多档底部抽屉拖拽时，手势如何在连续拖拽与离散档位之间落点？
- **列表侧滑** (`swipe-action`) — 列表行向左侧滑时，手势如何区分横竖意图，并在操作露出与全滑提交之间裁定？
- **长按上下文** (`touch-context`) — 触控长按目标时，手势如何在误触位移与持续时间中消歧，并在目标就近定位上下文操作？
- **分组** (`group-taxonomy`) — 信息块该怎么组织与隔断？
- **路径变形** (`path-morph`) — 矢量路径变形时，是走单纯的坐标线性插值，还是分解为相似变换（旋放）加极坐标残差形变？
- **二次确认** (`confirm-taxonomy`) — 执行破坏性操作时，该用多重的二次确认？
- **定位器** (`locator-taxonomy`) — 长页面里，用户怎么知道自己在哪里、怎么快速到达目标？
- **乐观更新** (`optimistic-rollback`) — 点完这一击，界面是等网络回执还是立即改？
- **长按选择** (`press-select`) — 列表中这一按，是直接打开还是激活批量选择？
- **下拉刷新** (`pull-refresh`) — 下拉手势何时接管滚动、何时提交刷新？
- **填写** (`fill-taxonomy`) — 填写前、填写中、提交后，这一栏该交代什么？
- **检索可解释性** (`bm25-explain`) — 检索排序怎么让人看明白？
- **读图** (`chart-read`) — 图上这一手是读数、过滤，还是改窗口？
- **变形** (`container-morph`) — 容器身份连续时，改的是宽、高、圆角，还是排版？停在展开态还是沿路收回？
- **拖放** (`drag-commit`) — 这一拖提交的是新顺序、一次接收、跨组转移，还是无效回弹？
- **展开** (`expand-inflow`) — 这块多出来的内容，是撑开文档流，还是盖一层？
- **引导** (`guide-interrupt`) — 引导何时出现、钉在谁身上、靠什么推进、结束后还挡不挡？
- **翻页** (`page-append`) — 这一批记录是整页替换，还是末尾追加？
- **滚动条** (`scroll-chrome`) — 滚动提示是开场邀请，还是位置轨道？
- **边光** (`border-beam`) — 高光该走边框还是铺满卡片？
- **按钮** (`button-taxonomy`) — 这个动作该有多重？
- **图表** (`chart-taxonomy`) — 这组数据要看什么？
- **首屏** (`hero-taxonomy`) — 打开第一眼要回答什么？
- **登录** (`login-taxonomy`) — 登录是一张卡、分栏、沉浸、角色入口，还是分步？
- **浮层** (`overlay-taxonomy`) — 这块浮层打不打断、贴不贴触发点？
- **进度** (`progress-taxonomy`) — 进度能不能算？
- **复习** (`recall-grade`) — 翻开之后提交的是记得程度，还是只是下一张？
- **计时** (`timer-taxonomy`) — 这一段时间是正数累计，还是倒数专注？
- **校验** (`validation-taxonomy`) — 错误该在什么时候说？
- **扫光** (`glyph-sweep`) — 扫光该跟字走还是跟块走？
- **内凹角** (`inverted-notch`) — 内凹角该挖孔还是缝回去？
- **视线** (`look-quantize`) — 视线该连续转还是落到格子？
- **多级菜单** (`intent-cascade`) — 斜向穿越该不该换项？
- **导航栏** (`nav-taxonomy`) — 这块叫导航的东西住在哪、怎么开？
- **侧边栏** (`sidebar-taxonomy`) — 靠左那一块占不占位、怎么让路？
- **呈现路由** (`render-route`) — 这一轮该用纯文本、契约组件，还是 iframe 沙盒？坏包怎么报错？
- **沙盒桥** (`sandbox-bridge`) — iframe 沙盒一边生成一边送到宿主时，字段怎样依次渲染、高度怎样跟着内容走、不合法的回传怎样被拦住？

## Edges

- `transient-stage` contrast `notify-taxonomy` — 情感瞬态反馈是语境余韵，不是必须读完的结果通知条
- `transient-stage` contrast `border-beam` — 留白瞬态舞台按事件触发并归零，不是常驻循环的边框高光
- `transient-stage` contrast `container-morph` — 借用既有留白演出不改变容器盒模型，不是容器按轴变形
- `transient-stage` contrast `carousel-taxonomy` — 状态切换触发的是瞬态氛围舞台，不是把内容画布切到下一屏
- `event-timeline` contrast `progress-taxonomy` — 日期事件不是完成步骤
- `event-timeline` contrast `page-append` — 播放已有节点不是加载下一页
- `overflow-trace` after `layout-taxonomy` — 边界修好后再决定页面骨架
- `overflow-trace` contrast `align-craft` — 越界约束不是基线与焦点对齐
- `align-craft` contrast `layout-taxonomy` — 对齐不是换骨架
- `assistant-chrome` contrast `layout-taxonomy` — 助手住哪不是整页骨架
- `assistant-chrome` contrast `overlay-taxonomy` — 选区工具条不是弹窗
- `carousel-taxonomy` contrast `notify-taxonomy` — 切画面不是通知跑马灯
- `carousel-taxonomy` contrast `layout-taxonomy` — 切画面不是瀑布骨架
- `carousel-taxonomy` contrast `recall-grade` — 切下一张不是提交记得程度
- `dashboard-layers` contrast `chart-taxonomy` — 下钻不是换图种
- `dashboard-layers` contrast `layout-taxonomy` — 层递不是仪表盘皮
- `layout-taxonomy` after `sidebar-taxonomy` — 若靠左那一栏才是问题
- `layout-taxonomy` after `nav-taxonomy` — 若问的是顶栏去哪
- `layout-taxonomy` contrast `sidebar-taxonomy` — 整页骨架不是侧栏占位
- `layout-taxonomy` contrast `nav-taxonomy` — 这一页怎么铺不是顶栏去哪
- `layout-taxonomy` contrast `carousel-taxonomy` — 瀑布骨架不是切画面
- `layout-taxonomy` after `hero-taxonomy` — 若问的是不滚动那一眼要确认什么
- `layout-taxonomy` contrast `hero-taxonomy` — 一屏占满不是第一眼回答什么
- `layout-taxonomy` contrast `login-taxonomy` — 工作区分栏不是登录左右栏
- `layout-taxonomy` after `drag-commit` — 模块骨架定好后，决定拖动何时提交新顺序
- `notify-taxonomy` after `overlay-taxonomy` — 若必须先处理才能继续
- `notify-taxonomy` contrast `overlay-taxonomy` — 提示不打断当前任务，弹窗才打断
- `notify-taxonomy` contrast `progress-taxonomy` — 结果提示不是进度
- `notify-taxonomy` contrast `fill-taxonomy` — 结果 toast 不是提交后的成功页
- `tab-taxonomy` contrast `nav-taxonomy` — 页签切的是这一页里的面板，不是顶栏去哪
- `transcript-stream` contrast `assistant-chrome` — 转录流是真实人际多轮对话与声纹时空绑定，不是单体 AI 助手交互形态
- `transcript-stream` contrast `page-append` — 流式语音是持续时间轴上的 token/turn 增量打字机，不是记录集翻页或末尾批量追加
- `transcript-stream` contrast `notify-taxonomy` — 重叠抢话是就地气泡视觉呼吸与状态胶囊，不是模态或打断式通知
- `transcript-stream` contrast `layout-taxonomy` — 会后双栏分屏是时间轴流水与纪要画布的语义联动，不是通用等宽栅格
- `table-taxonomy` contrast `page-append` — 筛选留下的是当前视图，记录还在；翻页会丢掉上一页
- `table-taxonomy` contrast `press-select` — 勾选一直在，批量条等已选数量大于 0 才换掉搜索；不是长按才进入选择
- `table-taxonomy` after `empty-taxonomy` — 筛到零条时，空白原因是条件，该改条件
- `table-taxonomy` contrast `drag-commit` — 点金额换的是排序方向，不是把行拖成新顺序
- `table-taxonomy` contrast `dashboard-layers` — 一行是一条待跟进的记录，不是从指标往下钻
- `picker-taxonomy` contrast `control-taxonomy` — 选哪种选择器不是填还是选
- `picker-taxonomy` contrast `dropdown-taxonomy` — 尺子、双端、步进或整页逐级选，不是往下展开的提交模型
- `picker-taxonomy` contrast `wheel-picker` — 横向尺子不是滚轮圆柱吸附
- `wheel-picker` contrast `control-taxonomy` — 滚轮选择器针对有序滚动吸附，不是下拉面板单选
- `wheel-picker` contrast `sidebar-taxonomy` — 滚轮选择器是移动端触控输入控件，不是桌面鼠标滚轮侧栏
- `wheel-picker` after `timer-taxonomy` — 滚轮选择器设定时长后，再由计时器管理正数倒数会话
- `wheel-picker` contrast `sheet-snap` — 滚轮吸附是内容滚动量化到基准线，不是抽屉容器高度吸附
- `wheel-picker` contrast `picker-taxonomy` — 圆柱滚轮不是横向尺子，也不是按步加减
- `control-taxonomy` after `dropdown-taxonomy` — 若答案是往下展开的固定短列表
- `control-taxonomy` contrast `dropdown-taxonomy` — 可见的单选和复选不是下拉面板
- `control-taxonomy` after `validation-taxonomy` — 若问题是错误何时开口
- `control-taxonomy` contrast `validation-taxonomy` — 填还是选不是何时报错
- `control-taxonomy` contrast `button-taxonomy` — 填还是选不是按钮有多重
- `control-taxonomy` after `fill-taxonomy` — 若问题是填写前中后该交代什么
- `control-taxonomy` contrast `fill-taxonomy` — 填还是选不是三个时刻该交代什么
- `control-taxonomy` after `picker-taxonomy` — 若已经确定是选，但选的是刻度、区间、数量、路径或日期
- `control-taxonomy` contrast `picker-taxonomy` — 填还是选不是选哪种选择器
- `dropdown-taxonomy` after `intent-cascade` — 若改成 hover 跟手
- `dropdown-taxonomy` contrast `control-taxonomy` — 往下展开的提交模型，不是先问填还是选
- `dropdown-taxonomy` contrast `overlay-taxonomy` — 往下提交一个值不是打断式浮层
- `dropdown-taxonomy` contrast `picker-taxonomy` — 往下展开提交路径或日期，不是尺子、双端、步进或整页逐级选
- `empty-taxonomy` contrast `pending-taxonomy` — 为什么空不是屏幕上该留骨架还是空
- `empty-taxonomy` contrast `notify-taxonomy` — 空状态不是一条 toast
- `empty-taxonomy` contrast `progress-taxonomy` — 加载失败可重试不是进度条
- `pending-taxonomy` contrast `progress-taxonomy` — 骨架不是转圈进度
- `pending-taxonomy` contrast `notify-taxonomy` — 空状态不是一条提示
- `pending-taxonomy` contrast `page-append` — 骨架不是已经到了一截
- `pending-taxonomy` after `empty-taxonomy` — 若已经确定占位是空状态，再问为什么空
- `cone-reveal` contrast `look-quantize` — 锥光是连续角域覆盖，不是落到图集格子
- `cone-reveal` contrast `glyph-sweep` — 锥光揭开碰到的字，不是沿字形扫一道高光
- `cone-reveal` contrast `fill-taxonomy` — 空间揭开密文字形不是填写三个时刻该交代什么
- `cursor-spring` contrast `intent-cascade` — 光标斜向穿越的安全三角不是网络丢包的惯性重建
- `cursor-spring` contrast `look-quantize` — 离散格子量化不是物理阻尼连续平滑
- `cursor-spring` contrast `optimistic-rollback` — 本地高频状态先行响应不是多人低频采样的物理插值
- `sling-throw` contrast `slide-confirm` — 弹弓是离轨抛体改值，不是沿轨位移过门槛承诺
- `sling-throw` contrast `drag-commit` — 落点是轨道上的量化值，不是列表重排或跨组接收
- `sling-throw` contrast `wheel-picker` — 抛体落地量化不是滚轮吸附基准线
- `slide-confirm` contrast `confirm-taxonomy` — 连续物理位移滑块是极限不可逆门禁，不同于模态弹窗与点击阶梯
- `slide-confirm` contrast `swipe-action` — 滑动确认是单向单一阈值防误触门禁，列表侧滑是多动作就近露出与全滑触发
- `slide-confirm` contrast `drag-commit` — 滑动确认是标量位移承诺，拖拽提交是空间落位与列表重排
- `sheet-snap` contrast `overlay-taxonomy` — 多档吸附抽屉不是二元阻断的操作菜单
- `sheet-snap` contrast `expand-inflow` — 覆盖层档位吸附不是流内排版撑开
- `sheet-snap` contrast `drag-commit` — 抽屉高度吸附不是拖放改变数据顺序
- `sheet-snap` contrast `pull-refresh` — 抽屉多档定位不是顶部单向阈值触发刷新
- `swipe-action` contrast `confirm-taxonomy` — 列表侧滑操作是多状态快捷手势体系，不是单纯的危险操作拦截滑块
- `swipe-action` contrast `press-select` — 列表侧滑露出针对单行的就近动作，长按则是激活列表多选批处理模式
- `swipe-action` contrast `pull-refresh` — 侧滑是列表内部各行的水平局部接管，下拉刷新是顶部容器级的纵向接管
- `swipe-action` contrast `drag-commit` — 侧滑是露出动作面板或触发提交，不是拖拽改变记录的排序位置
- `touch-context` contrast `press-select` — 长按就近弹出单条操作菜单，不是长按进入多选批处理模式
- `touch-context` contrast `overlay-taxonomy` — 触控上下文菜单由手势就近触发并带手抖消歧，不是桌面端点击静态按钮的 Popover
- `touch-context` contrast `confirm-taxonomy` — 长按就近菜单是快捷操作入口，不是长按蓄力防误触确认
- `group-taxonomy` contrast `layout-taxonomy` — 区块内部组织与隔断不是整页骨架铺法
- `group-taxonomy` contrast `fill-taxonomy` — 表单按任务分段不是填写前中后的状态交代
- `group-taxonomy` contrast `control-taxonomy` — 表单分组不是输入控件形态
- `group-taxonomy` contrast `align-craft` — 分组节奏与分割线不是文字基线与盒子对齐
- `path-morph` contrast `container-morph` — 矢量路径形变不是容器盒模型拉伸
- `path-morph` contrast `glyph-sweep` — 路径连续形变不是文本高光扫光
- `confirm-taxonomy` contrast `overlay-taxonomy` — 破坏性确认阶梯不是浮层贴附分类
- `confirm-taxonomy` contrast `button-taxonomy` — 二次确认拦截机制不是按钮视觉层级
- `confirm-taxonomy` contrast `optimistic-rollback` — 事后撤销窗口不是网络失败回滚
- `confirm-taxonomy` contrast `press-select` — 长按确认防误触不是长按激活多选
- `locator-taxonomy` contrast `nav-taxonomy` — 页面内定位不是整站全局路由
- `locator-taxonomy` contrast `scroll-chrome` — 阅读进度不是滚动条皮肤
- `locator-taxonomy` contrast `tab-taxonomy` — 大纲锚点不是页签切换
- `locator-taxonomy` contrast `fill-taxonomy` — 分步向导不是表单字段按需披露
- `optimistic-rollback` contrast `pending-taxonomy` — 乐观更新不是等骨架占位
- `optimistic-rollback` contrast `progress-taxonomy` — 乐观更新不是在等待中转圈算进度
- `optimistic-rollback` contrast `notify-taxonomy` — 乐观状态不是一条消息通知
- `optimistic-rollback` contrast `button-taxonomy` — 乐观触发不是按钮重量
- `press-select` contrast `control-taxonomy` — 长按进入模式不是常驻复选框
- `press-select` contrast `drag-commit` — 长按进入选择不是拖动提交
- `press-select` contrast `page-append` — 批量选择不是列表翻页
- `pull-refresh` contrast `scroll-chrome` — 下拉刷新不是滚动条轨道
- `pull-refresh` contrast `page-append` — 顶部下拉刷新不是底部追加记录
- `pull-refresh` contrast `progress-taxonomy` — 下拉阻尼指示器不是工作进度条
- `fill-taxonomy` contrast `control-taxonomy` — 三个时刻该交代什么不是填还是选
- `fill-taxonomy` after `validation-taxonomy` — 若问题是错误何时开口
- `fill-taxonomy` contrast `validation-taxonomy` — 当场能改不是何时开口
- `fill-taxonomy` contrast `notify-taxonomy` — 提交成功不是一条 toast
- `bm25-explain` contrast `dashboard-layers` — 检索分数拆解不是业务看板层递
- `bm25-explain` contrast `chart-taxonomy` — 排序贡献瀑布图不是通用数据图表
- `bm25-explain` contrast `control-taxonomy` — 检索输入与参数实验不是普通表单填写
- `chart-read` contrast `chart-taxonomy` — 读数手势不是选图种
- `chart-read` contrast `dashboard-layers` — 图内换层不是看板从结果往下钻
- `chart-read` contrast `look-quantize` — 最近邻吸附是读点，不是视线落到格子
- `container-morph` contrast `overlay-taxonomy` — 同一容器变形不是新开一层
- `container-morph` contrast `carousel-taxonomy` — 连续变形不是切画面
- `container-morph` contrast `sidebar-taxonomy` — 不是侧栏变宽占位
- `container-morph` contrast `path-morph` — 容器按轴连续变形不是矢量路径极坐标形变
- `drag-commit` contrast `look-quantize` — 拖放提交不是视线落到格子
- `drag-commit` contrast `carousel-taxonomy` — 不是转产品的角度
- `drag-commit` contrast `layout-taxonomy` — 不是拖动分栏分隔条
- `expand-inflow` contrast `overlay-taxonomy` — 流内撑开不是侧滑抽屉
- `expand-inflow` contrast `carousel-taxonomy` — FAQ 手风琴不是列宽画廊
- `expand-inflow` contrast `sidebar-taxonomy` — 内容树不是主导航多级
- `expand-inflow` after `page-append` — 若是列表变长而不是一块面板开合
- `guide-interrupt` contrast `overlay-taxonomy` — 教学打断不是任务弹窗
- `guide-interrupt` contrast `notify-taxonomy` — 教怎么用不是报已经发生的事
- `guide-interrupt` contrast `inverted-notch` — 挖孔遮罩不是卡片内凹角
- `page-append` contrast `carousel-taxonomy` — 列表翻页不是走马灯
- `page-append` contrast `expand-inflow` — 集合怎么长不是一块面板怎么开
- `page-append` contrast `pending-taxonomy` — 已经到了一截不是骨架占位
- `page-append` contrast `progress-taxonomy` — 不是工作进度
- `scroll-chrome` contrast `progress-taxonomy` — 文档滚过不是工作进度
- `scroll-chrome` after `nav-taxonomy` — 若点的是章节而不是比例
- `scroll-chrome` contrast `nav-taxonomy` — 点列不是章节锚点
- `border-beam` contrast `glyph-sweep` — 高光走边框不是走字形
- `button-taxonomy` contrast `control-taxonomy` — 按钮重量不是填还是选
- `chart-taxonomy` after `dashboard-layers` — 若数字要对着结果往下钻
- `chart-taxonomy` contrast `dashboard-layers` — 选对图不是下钻
- `hero-taxonomy` contrast `layout-taxonomy` — 第一眼回答什么不是整页怎么铺
- `hero-taxonomy` contrast `login-taxonomy` — 首屏不是登录卡
- `login-taxonomy` contrast `layout-taxonomy` — 登录卡怎么摆不是整页骨架
- `login-taxonomy` contrast `hero-taxonomy` — 登录不是卖点首屏
- `overlay-taxonomy` after `dropdown-taxonomy` — 若它是往下展开且提交一个值
- `overlay-taxonomy` contrast `nav-taxonomy` — 内容抽屉不是汉堡主导航
- `overlay-taxonomy` contrast `sidebar-taxonomy` — 右侧抽屉不是隐藏式侧栏
- `overlay-taxonomy` contrast `notify-taxonomy` — 必须先处理的弹窗不是一条提示
- `overlay-taxonomy` contrast `guide-interrupt` — 任务浮层不是教学引导
- `overlay-taxonomy` contrast `expand-inflow` — 侧滑抽屉不是流内撑开
- `progress-taxonomy` contrast `notify-taxonomy` — 进度不是一条 toast
- `progress-taxonomy` contrast `pending-taxonomy` — 进度是工作正在发生，不是布局占位
- `progress-taxonomy` contrast `timer-taxonomy` — 进度能不能算不是这一段往上还是往下
- `progress-taxonomy` contrast `scroll-chrome` — 工作进度不是文档滚过
- `progress-taxonomy` contrast `page-append` — 工作进度不是列表翻页
- `recall-grade` contrast `carousel-taxonomy` — 翻面打分不是切下一张画面
- `recall-grade` contrast `pending-taxonomy` — 今日无到期不是一条空提示
- `recall-grade` contrast `overlay-taxonomy` — 三个记得程度不是确认弹窗
- `timer-taxonomy` contrast `progress-taxonomy` — 计时的方向不是进度能不能算
- `timer-taxonomy` contrast `notify-taxonomy` — 专注到点不是一条 toast
- `validation-taxonomy` contrast `control-taxonomy` — 何时报错不是填还是选
- `validation-taxonomy` contrast `notify-taxonomy` — 行内报错不是一条 toast
- `validation-taxonomy` contrast `overlay-taxonomy` — 提交一次标出不是 modal 确认
- `validation-taxonomy` contrast `fill-taxonomy` — 何时开口不是三个时刻该交代什么
- `glyph-sweep` contrast `border-beam` — 扫光跟字走，不是沿卡片边框
- `nav-taxonomy` after `dropdown-taxonomy` — 若它是往下展开的面板
- `nav-taxonomy` after `sidebar-taxonomy` — 若它是靠左的一栏
- `nav-taxonomy` contrast `dropdown-taxonomy` — 站点栏目不是表单下拉
- `nav-taxonomy` contrast `sidebar-taxonomy` — 汉堡抽屉不是隐藏式侧栏
- `nav-taxonomy` after `tab-taxonomy` — 若它是页内切内容的一排标签
- `nav-taxonomy` contrast `tab-taxonomy` — 顶栏去哪不是页里切面板
- `nav-taxonomy` contrast `overlay-taxonomy` — 汉堡抽屉不是这一页的内容抽屉
- `nav-taxonomy` contrast `scroll-chrome` — 章节锚点不是滚动比例
- `sidebar-taxonomy` after `intent-cascade` — 若多级改成 hover 跟手
- `sidebar-taxonomy` contrast `overlay-taxonomy` — 隐藏式侧栏不是右侧内容抽屉
- `render-route` contrast `assistant-chrome` — 助手住在哪，不是这一轮用哪种表面来呈现
- `render-route` contrast `transcript-stream` — 半截包是未闭合的路由 JSON，不是语音 token 的打字机
- `sandbox-bridge` contrast `transcript-stream` — 沙盒桥按固定字段拼一份隔离文档，不是话轮上的增量打字
- `sandbox-bridge` contrast `pending-taxonomy` — 占位句只持续到 css 完成，之后必须让出预览，不是一块一直占着的骨架
- `sandbox-bridge` contrast `assistant-chrome` — 回传是沙盒里两个白名单函数，不是助手壳该放在页面哪一侧

## How to read a row

- **Category** is `pointer` | `layout` | `controls` | `feedback` | `craft`.
- **Idea** is the transferable rule, not the demo skin.
- **Updated** is the day to bump when the study changes. The lab sorts by it.
- Do not keep a neighbor census in `idea.md`. The graph is `asks` + `links`.
