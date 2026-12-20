# dist · 构建产物

由 `npm run android:apk` 生成：

```text
MyBench-<version>-android.apk
MyBench-<version>-android.apk.sha256
```

命名遵循 `<name>-<version>-<platform>.<ext>`。默认 APK 使用项目 release
keystore 正式签名；`-debug` 产物仅供本地调试。不要把本目录当作源码修改。
