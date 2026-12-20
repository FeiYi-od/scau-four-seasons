# 两人局域网直连

`src/app/peer.ts` 提供一个可靠、有序的 WebRTC 数据通道。页面可以放在 GitHub Pages、本机静态服务器或单文件离线版中。只要两台设备能通过局域网互通，就不需要互联网、账号、信令服务或中继。导入模块和创建对象时都不会发起连接。

## 配对

1. 主机调用 `await link.invite()`，把返回的整段 `WS1-I-` 邀请码私下交给同伴。
2. 同伴调用 `await link.answer(邀请码)`，把返回的整段 `WS1-A-` 回复码交回主机。
3. 主机调用 `await link.accept(回复码)`。两端分别收到 `open` 后再发送数据。关闭一个页面的连接时调用 `link.close()`，可重复调用。

每端各自创建对象。下面三种操作分别由对应一端的用户触发。

```ts
import {PairLink} from './peer'

const link = new PairLink(
  message => receive(message),  // 交给上层协议验证
  state => showStatus(state)
)
const createInvite = () => link.invite()
const makeReply = (offer: string) => link.answer(offer)
const applyReply = (reply: string) => link.accept(reply)
```

两次复制只交换建立连接所需的信息。码的长度取决于本机网卡数量，支持粘贴时带空白和换行。建议使用可选中、可换行的文本框，并在剪贴板 API 不可用时保留手动复制。不要把码放进页面链接、遥测、日志或公开聊天。码包含临时会话标识、连接凭据、证书指纹及主机候选。浏览器可能提供 mDNS 名称，也可能提供局域网 IP。只向要一起玩的同伴提供，收到可信邀请之后再主动答复。

## 生命周期和消息

- `opening` 表示正在收集候选或等待握手。收集上限为 8 秒。每端从开始配对起最多等待 3 分钟，浏览器也可能更早报告失败。
- `open` 表示数据通道已打开。`accept` 的 Promise 成功只代表浏览器接受了回复。连接时没有任何自动发送的游戏数据。
- `closed` 表示主动结束或收到对方关闭。`failed` 表示连接失败或等待超时。短暂断网给 10 秒恢复时间。重建连接时重新交换两段码。再次邀请或应答另一份有效邀请会先结束旧连接。
- 错码、过长的码、回复与邀请不匹配会拒绝 Promise，保留当前邀请。常见错误包括 `pair-invalid-code`、`pair-same-room`、`pair-unmatched-reply`。关闭期间尚未完成的操作以 `pair-closed` 结束。页面缺少 WebRTC、没有可用本地候选时分别报 `pair-unavailable`、`pair-no-local-address`。
- `link.send(data)` 按 JSON 序列化，UTF-8 上限 32 KiB，待发总量上限 128 KiB。返回 `true` 代表已交给浏览器排队。未连接、非有限数、无法序列化、过大或队列已满时返回 `false`，模块不缓存或重发。频繁的位置更新只需保留最新一份。
- 收到的数据类型是 `unknown`。模块丢弃二进制、超限和不合法的 JSON。上层应验证消息类型、权限、数值范围和顺序，不能把网络输入直接变成游戏或调试指令。

## 网络与验证

配置使用空的 `iceServers`，只交换局域网 UDP 主机候选。模块从允许的字段重建单条数据通道描述，不传递任意 SDP，不请求相机、麦克风、定位或系统剪贴板。浏览器会进行本地地址发现及 ICE 连通性检查。访客 Wi-Fi 的客户端隔离、禁用 mDNS 或 UDP、本机隐私设置都可能使配对失败。此时先让设备接入能彼此访问的网络，再重新邀请。断开所有网卡后仍可以打开离线版，无法跨设备联机。

在 `engine/` 目录运行测试。脚本用现有构建依赖生成临时单文件页面，启动两个独立 Chromium 进程。一个由 Playwright 提供 HTTPS 静态页，另一个在浏览器断网模式下打开本地 HTML。随后恢复局域网能力，继续拦截除初始页面外的全部网页请求。测试只输出状态和统计，不保留码、网络地址和凭据。

```sh
QA_OUT=local/peer node scripts/qa/peer.mjs
QA_OUT=local/peer-delay PEER_COPY_MS=35000 node scripts/qa/peer.mjs
```

`peer.json` 记录两次互换主机后的实际 ICE 路径、发送缓冲区、取消与超时结果。测试还覆盖多字节边界、错误和过期回复、关闭后重连、旧通道回调以及不支持 WebRTC 的页面。单机双进程验收不能替代跨设备网络兼容性测试。
