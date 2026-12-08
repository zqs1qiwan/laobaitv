# 老白 IPTV 组播源

按地区与运营商整理的 IPTV 组播播放列表，附自动匹配入口。公益项目，免费使用。

- 在线入口：<https://iptv.laobaitv.net/>
- 播放列表源文件：各运营商 / 省份目录下的 `main.m3u`
- 互联网频道：`stream/stream`，由脚本同步到各地区列表

> 本项目只收集与整理播放列表，不托管、不转播任何频道内容。所有源均来自公开网络或用户提交，仅供个人学习与技术研究。请在获取后 24 小时内删除，禁止商用与传播。使用即表示自行承担相关责任。

---

## 快速使用

把下面的地址粘贴到支持 M3U 的播放器即可。入口会根据访问 IP 自动判断运营商与地区，返回对应的组播转单播列表。

```text
https://iptv.laobaitv.net/
```

自动识别不准，或需要指定自己的 UDPXY 地址时，用 URL 参数：

| 参数 | 必填 | 说明 | 示例 |
|---|---|---|---|
| `isp` | 否 | 运营商：`chinamobile` / `chinaunicom` / `chinatelecom` | `chinaunicom` |
| `region` | 否 | 省份拼音，如 `shandong`、`beijing`、`sichuan` | `shandong` |
| `city` | 否 | 城市拼音，如 `zibo`、`jinan`、`chengdu` | `zibo` |
| `ip` | 否 | 自家 UDPXY / msd_lite 地址，默认 `192.168.2.1` | `192.168.100.1` |
| `port` | 否 | UDPXY 端口，默认 `4022` | `4200` |
| `mc` | 否 | 设为 `1` 返回纯组播列表，不经过 UDPXY 转换 | `1` |

示例：

```text
# 联通 · 山东 · 淄博，UDPXY 192.168.100.1:4200
https://iptv.laobaitv.net/?isp=chinaunicom&region=shandong&city=zibo&ip=192.168.100.1&port=4200

# 纯组播列表（播放器 / 路由器直接收组播）
https://iptv.laobaitv.net/?mc=1&isp=chinaunicom&region=shandong&city=zibo
```

> 组播转单播需要家里有 IPTV 线路，并在路由器上运行 UDPXY 或 msd_lite。没有 IPTV 线路时，只有 `stream/stream` 里的互联网频道可用。

---

## 播放列表说明

| 文件 / 地址 | 内容 | 适用场景 |
|---|---|---|
| `main.m3u` | 组播转单播列表，地址形如 `http://192.168.2.1:4022/rtp/239.x.x.x:port` | 路由器已跑 UDPXY，播放器走 HTTP |
| `main-multicast.m3u` | 纯组播列表，地址形如 `rtp://239.x.x.x:port` | 播放器或路由器直接收组播 |
| `stream/stream` | 互联网直播频道，无组播地址 | 所有网络环境 |
| `https://iptv.laobaitv.net/?mc=1` | 在线生成的纯组播列表 | 不想下载文件，直接订阅 |

`main-multicast.m3u` 由 `main.m3u` 自动生成，不要手工编辑。两种列表末尾的「互联网直播频道」区块都由 `stream/stream` 同步。

目录结构：

```text
chinamobile/          中国移动
  shandong/main.m3u
  shandong/jinan/main.m3u
  shandong/zibo/main.m3u
  ...
chinaunicom/          中国联通
chinatelecom/         中国电信
stream/stream         互联网频道源
scripts/sync_playlists.py  同步与生成脚本
```

---

## 已收集地区

| 运营商 | 省份 / 城市 |
|---|---|
| 中国移动 | 北京（OTT）、山东（省级 / 济南 / 淄博）、四川、新疆 |
| 中国联通 | 北京、山东（济南 / 淄博） |
| 中国电信 | 北京、贵州、四川（成都）、新疆 |

没有你的地区？提交 Issue 时请注明运营商、省份、城市，并尽量提供一条可测试的本地组播地址。没有本地测试环境时无法保证适配。

---

## 前置条件

1. 家里开通了运营商 IPTV，光猫 / 路由器能收到 IPTV 组播 VLAN。
2. 路由器上运行 UDPXY 或 msd_lite，把组播转成 HTTP 单播。
3. 播放器与路由器在同一局域网，或路由器端口已放行。

UDPXY 的安装、启动参数与常见问题见 [docs/UDPXY.md](docs/UDPXY.md)。

---

## 播放器配置

任意支持 M3U / TXT 订阅的播放器都可以，例如：

- **电视端**：TiviMate、Televizo、Kodi（PVR IPTV Simple Client）
- **手机 / 平板**：VLC、APTV
- **电脑**：VLC、PotPlayer

通用步骤：

1. 复制 `https://iptv.laobaitv.net/`（或带参数的地址）。
2. 在播放器里选择「添加 M3U 播放列表 / 远程订阅」。
3. 粘贴地址，等待加载。
4. 如果频道打不开，先在浏览器打开同一条地址，确认返回的是 M3U 文本而不是错误页。

> 不建议把带 `ip=` / `port=` 的地址分享给别人：那是你自己家的 UDPXY 地址。

---

## EPG 节目单

播放列表已带 `x-tvg-url`：

```text
https://epg.laobaitv.net
```

播放器支持 XMLTV 时，导入上面的地址即可显示节目单。频道台标由 `https://logo.laobaitv.net/<频道名>` 提供。

---

## 常见问题

**Q：打开入口显示的是 M3U 文本，不是网页。**
A：这是正常的。`https://iptv.laobaitv.net/` 本身就是订阅地址；用浏览器直接访问会看到文本。网页版入口请用浏览器打开 <https://iptv.laobaitv.net/>，或从 <https://laobaitv.net/> 进入。

**Q：频道全部打不开。**
A：先确认家里 IPTV 线路正常，再检查 UDPXY 是否在运行：

```bash
curl -s "http://192.168.2.1:4022/status" | head
```

状态页打不开，说明 UDPXY 没启动或地址 / 端口不对。

**Q：只有部分频道能播。**
A：不同地区的组播地址不同，自动识别可能落到邻省。用 `isp` / `region` / `city` 参数显式指定，或换成纯组播列表测试。

**Q：播放器提示 403 / 401。**
A：先确认地址没有过期；部分互联网频道需要特定 UA 或 Referer，本仓库不保证所有第三方频道长期可用。

**Q：能不能直接给公网地址？**
A：不能。组播只在家宽 IPTV 内网有效，UDPXY 也只应在局域网内使用。

---

## 贡献新地区

1. 在对应运营商目录下新建 `省份/城市/main.m3u`，格式参考已有文件。
2. 频道行使用 `#EXTINF`，地址写 UDPXY 形式：`http://<网关>:<端口>/rtp/<组播IP>:<端口>`。
3. 本地运行同步脚本，确认生成结果：

```bash
python3 scripts/sync_playlists.py
git diff
```

4. 提交 PR。推送 `main` 后 GitHub Actions 会自动同步 `stream/stream` 并生成 `main-multicast.m3u`。
5. 下线某地区最后一条组播频道时，在同一次提交里删除对应的 `main-multicast.m3u`。

---

## 免责声明

- 本项目不存储、不转播任何视频内容，仅整理公开的播放列表地址。
- 所有内容版权归原权利人所有。如有侵权，请提交 Issue 并提供权属证明，我们会尽快移除相关条目。
- 本项目不对任何第三方源的可用性、合法性、稳定性作保证。
- 请勿将本项目用于商业用途或任何违法用途。
