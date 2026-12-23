# transient-stage

状态切换的情感反馈借既有留白分层瞬现，约 2 秒归还净空；连切抢占，RTL 逻辑镜像，降动效直落静止。

理念说明见 [idea.md](idea.md)。

## 运行

```bash
make dev-study STUDY=transient-stage
```

或在课题目录独立启动：

```bash
npm install
npm run dev
```

打开 `http://127.0.0.1:5237/`。

在 Lab 里打开：`make dev` → `http://127.0.0.1:5173/s/transient-stage`。

舞台查询：`?stage=1&locale=ja&t=0.45&payload=scenic&mode=right`（默认静态驻留峰值帧）。支持 `locale=zh|en|ja|ar`、`t=0..1`、`payload=scenic|product`、`mode=right|wrong`、`wrong=persist|queue|broken-rtl`、`motion=reduced`。

对照台左边是「借留白且归零」正例，右边可在「常驻装饰 / 队列阻塞 / 硬编码 RTL」三个反例间切换。点击「连切压测 4×250ms」可对比 Latest-Wins 立即收敛与队列滞后；切换 `Scenic ↔ Product` 可验证无插画时同一状态机仍成立；打开「停住」可拖动相位 `t` 逐帧检查入场、驻留与退场归零。
