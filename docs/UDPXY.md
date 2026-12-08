# UDPXY 部署与排障

组播转单播（UDPXY / msd_lite）把运营商 IPTV 的 `rtp://` / `udp://` 组播流转成 HTTP，播放器才能通过 `http://<网关>:<端口>/rtp/<组播IP>:<端口>` 播放。

本文以 OpenWrt / iStoreOS 上的 `udpxy` 为例。其他系统只需保证：能收到 IPTV 组播、监听局域网地址、端口可达。

---

## 1. 前置条件

- 光猫 / 路由器已配置 IPTV VLAN，LAN 侧能收到组播。
- 路由器有可用的 IPTV 上行接口（常见为 `eth0`、`wan`、`iptv`，以实际为准）。
- 播放器与路由器在同一局域网。

检查组播是否可达：

```bash
# 安装 tcpdump 后执行，替换为你的 IPTV 接口
tcpdump -i eth0 -n udp port 8000
```

有持续入站包才说明组播到了路由器。

---

## 2. 安装

OpenWrt / iStoreOS：

```bash
opkg update
opkg install udpxy luci-app-udpxy
```

没有 `luci-app-udpxy` 时只装 `udpxy`，用命令行启动。

---

## 3. 启动

默认参数：

```bash
/usr/bin/udpxy -T -v -S -a br-lan -p 4022 -m eth0 -c 20
```

| 参数 | 作用 | 说明 |
|---|---|---|
| `-T` | 前台运行 | 便于日志与进程守护；后台运行可去掉 |
| `-v` | 详细日志 | 排障时打开 |
| `-S` | 客户端统计 | `/status` 页面显示连接数 |
| `-a br-lan` | 监听地址 / 接口 | 一般写 `br-lan`；写 `0.0.0.0` 会监听所有接口 |
| `-p 4022` | 端口 | 与播放列表里的 `port` 一致 |
| `-m eth0` | 组播上行接口 | 换成实际 IPTV 接口 |
| `-c 20` | 最大客户端数 | 默认 3，家庭可设 10–20 |

放行防火墙：

```bash
uci add firewall rule
uci set firewall.@rule[-1].name='Allow-UDPXY'
uci set firewall.@rule[-1].src='lan'
uci set firewall.@rule[-1].dest_port='4022'
uci set firewall.@rule[-1].proto='tcp'
uci set firewall.@rule[-1].target='ACCEPT'
uci commit firewall
/etc/init.d/firewall reload
```

开机自启（如果使用 init 脚本）：

```bash
/etc/init.d/udpxy enable
/etc/init.d/udpxy start
```

---

## 4. 验证

```bash
# 状态页
curl -s "http://192.168.2.1:4022/status" | head

# 直接拉一条组播流，能持续输出说明转换成功
curl -s "http://192.168.2.1:4022/rtp/239.3.1.129:8008" -o /dev/null --max-time 5
```

状态页能打开但播放器打不开，通常是：

- 播放列表里的 `ip` / `port` 与 UDPXY 不一致。
- 防火墙只放行了 TCP，播放器用了别的端口。
- 播放器在访客 Wi-Fi / 不同 VLAN，访问不到路由器 LAN。

---

## 5. 常见问题

**UDPXY 启动即退出**
`-m` 指定的接口不存在，或没有组播路由。用 `ip addr` 确认接口名，用 `ip route` 确认组播走哪个接口。

**状态页 404 / 拒绝连接**
UDPXY 没启动、端口被占用，或 `-a` 监听的不是 `br-lan`。`ps | grep udpxy` 与 `netstat -lntp | grep 4022` 一起看。

**播放几秒就断**
提高 `-c` 客户端数；检查 Wi-Fi 是否开启了组播增强 / IGMP snooping；4K 高码率优先有线。

**换台很慢**
UDPXY 首次加入组播需要时间，属正常现象。可尝试 `msd_lite`，它对快速换台更友好。

**只有自己家能看，外面打不开**
这是设计如此。不要把 UDPXY 暴露到公网；需要远程观看时用 VPN 回家庭网络。

---

## 6. 参考

- 官方参数：`udpxy -h`
- 本项目默认值：`192.168.2.1:4022`，与 `README.md` 的「快速使用」一致。
