# webPan

`webPan` 是一个 PHP 7.1 可部署的网盘链接分享站原型，支持百度网盘和夸克网盘资源整理。

## 当前功能

- 前台资源库列表
- 分类筛选
- 关键词搜索
- 百度网盘 / 夸克网盘跳转
- 同一 IP 只能免费提取一次网盘链接
- 免费次数用完后，需要微信扫码注册或看广告解锁
- 提取码默认隐藏，微信扫码确认后显示
- 点击量统计
- 手机友好的快速发布后台
- 粘贴分享文本后自动识别：
  - 百度网盘链接
  - 夸克网盘链接
  - 提取码 / 密码 / code
  - 书名号中的资源标题
- JSON 文件存储，方便先看效果

## 目录结构

```text
index.php              PHP 单入口和 API
frontend/index.html    页面结构
frontend/style.css     页面样式
frontend/app.js        前端交互
data/resources.json    首次运行后自动生成的数据文件
data/ip_access.json    首次提取链接后自动生成的 IP 访问记录
```

## 本地运行

```bash
php -S 127.0.0.1:8002 index.php
```

访问：

```text
http://127.0.0.1:8002
```

## 宝塔部署

1. 创建 PHP 站点，选择 PHP 7.1。
2. 上传项目到站点根目录。
3. 确认运行目录能直接访问 `index.php`。
4. Nginx 伪静态：

```nginx
location / {
    try_files $uri $uri/ /index.php?$query_string;
}
```

## 后续建议

- 加管理员登录
- JSON 存储升级为 MySQL
- 增加资源编辑、删除、隐藏、失效标记
- 增加批量导入
- 接入真实微信公众号扫码回调
- 接入真实广告平台回调
- 增加投诉删除入口和免责声明
