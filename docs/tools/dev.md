# 开发工具 · 程序员的离线九件套

> 返回 [README](../../README.md) · [工具索引](README.md)

底部「开发」Tab 与科学页顶部入口都能进入同一个独立工作台，
九个工具用横向胶囊切换，输入与结果都只在本机处理。

- **进制与位运算**：任意进制互转、32 位补码，以及 AND / OR / XOR / 左右移；
  使用 `BigInt`，超过 2⁵³ 也不丢精度
- **JSON**：`JSON.parse` 严格校验后格式化、压缩或递归键排序，并统计键数、深度与字节数
- **Base64 / URL**：UTF-8 字节级 Base64 与 `encodeURIComponent` 往返，中文与 emoji 不乱码
- **SHA 哈希**：调用 WebCrypto 计算 SHA-1 / SHA-256 / SHA-384 / SHA-512 十六进制摘要
- **正则测试**：实时高亮全部命中，列出索引、分组与位置，支持 `gimsuy`
- **时间戳**：秒 / 毫秒自动识别，输出本地时间、UTC、ISO 8601、星期与相对时间
- **JWT 解析**：拆出 Header / Payload 并格式化，按当前时间检查 `exp` / `nbf` / `iat`；
  仅本地 Base64URL 解码，不验证签名，也不上传令牌
- **UUID**：批量生成 RFC 4122 v4，可选大小写与去连字符
- **命名转换**：camelCase、PascalCase、snake_case、kebab-case、CONSTANT_CASE 等，
  附字符 / 词 / 行 / UTF-8 字节统计

全局搜索也能直接搜到每个工具，例如「base64」「时间戳」「snake」，
选中后落到对应工具页。
