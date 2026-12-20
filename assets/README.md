# assets · APK 源图

供 `@capacitor/assets` 生成 Android 图标与启动屏：

- `icon.png`：1024×1024 应用图标
- `splash.png`：2732×2732 启动屏

重新生成：

```powershell
npx capacitor-assets generate --android `
  --iconBackgroundColor "#05070d" --iconBackgroundColorDark "#05070d" `
  --splashBackgroundColor "#05070d" --splashBackgroundColorDark "#05070d"
```

生成结果写入 `android/app/src/main/res/`。网页 PWA 图标在 `app/icons/`，
由 `tools/make-icons.ps1` 维护。
