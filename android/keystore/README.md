# Release keystore

本目录保存 MyBench 的正式签名密钥，**不要提交到公开仓库，也不要删除**。

```text
android/keystore/mybench-release.jks   ← 私钥，必须备份
android/keystore.properties            ← 密码与别名，必须备份（已在 .gitignore）
```

## 重要

- 丢失 keystore 或密码后，已安装的正式版无法覆盖升级，只能换 applicationId
  重新发布，用户数据会丢失。
- 从 debug 签名切换到本密钥后，旧 debug APK 不能直接覆盖安装，需要先卸载；
  卸载会清除 WebView 的 localStorage。
- 备份时把 `.jks` 与 `keystore.properties` 放在加密介质或密码管理器中，
  不要上传网盘公开链接。

## 证书指纹

```text
CN=MyBench, OU=Personal, O=MyBench, L=Local, ST=Local, C=CN
SHA-256: 3344C5B5A9A7EE3E208BAC0AD3845CCFEBD602CDC88074E7639A9C75C7351032
```

发布前用 `apksigner verify --print-certs` 核对，指纹不一致时停止分发。

## 备份检查

- [ ] `.jks` 与 `keystore.properties` 同时备份，缺一不可
- [ ] 备份放在加密磁盘或密码管理器，不进入 Git、网盘公开链接或聊天记录
- [ ] 至少保留两份异地副本，并记录备份日期
- [ ] 在另一台机器上用 `keytool -list` 验证备份可打开、别名仍为 `mybench`
- [ ] 备份密码与 keystore 密码分开保管

## 构建

```powershell
npm.cmd run android:apk          # 正式签名（默认）
npm.cmd run android:apk:debug    # 仅供本地调试，文件名带 -debug
```

产物：

```text
dist/MyBench-X.Y.Z-android.apk
dist/MyBench-X.Y.Z-android.apk.sha256
```

校验签名：

```powershell
$sdk = $env:ANDROID_HOME
$bt = Get-ChildItem "$sdk\build-tools" -Directory | Sort-Object Name -Descending | Select-Object -First 1
& "$($bt.FullName)\apksigner.bat" verify --print-certs "dist\MyBench-X.Y.Z-android.apk"
```

证书应显示 `CN=MyBench`，而不是 `CN=Android Debug`。
