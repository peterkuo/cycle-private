# Cycle Private

**Live site:** https://peterkuo.github.io/cycle-private/
**Public directory:** https://peterkuo.github.io/webApps/
**Status:** `v001 · Beta`

A gentle, 100% local, zero-cloud private period and ovulation calendar. All cycle logs, flow intensities, symptoms, moods, notes, and PIN hashes stay strictly inside your browser — no account, no server, no ads, and zero cloud uploads.

## Key Features

- **100% On-Device Privacy:** Zero backend, zero tracking of personal inputs, works completely offline once loaded.
- **Calm, High-Clarity Calendar:** Log period start/end dates, flow intensity (`spotting`, `light`, `medium`, `heavy`), symptoms, moods, and private notes. Automatic estimates for your next period, ovulation day, and fertile window.
- **Starter Sample Cycles:** Opens with gentle sample cycles anchored to today so you can explore predictions immediately — edit any day or tap **Start blank** to begin fresh.
- **Three Built-in Privacy Safeguards:**
  1. **Add to Home Screen Guidance (PWA Standalone):** Helps prevent iOS Safari from clearing local storage after 7 days of browser inactivity.
  2. **One-Click Encrypted / Plain JSON Backup & Restore:** Encrypt backups client-side with Web Crypto (`AES-256-GCM` + `PBKDF2-SHA256`, 150,000 iterations) before downloading, safe even for cloud drives. Also supports plain JSON and merge/replace preview.
  3. **`.ics` Calendar Reminder Export:** Exports the next 3 predicted period start dates as a standard RFC 5545 `.ics` file with customizable lead-time alarms and a discreet neutral title by default.
- **Optional Local PIN Lock:** Protects against casual shoulder-surfing on your device. Stored only as a salted SHA-256 hash — never in plain text. Auto-locks after returning from background (> 2 min).
- **One-Click Data Destruction:** Permanently erases all local cycle logs, notes, preferences, and PIN from this device after explicit confirmation.

## Medical Notice

Cycle, ovulation, and fertile window estimates are strictly for personal reflection and planning. They are **not** medical advice, diagnosis, or a reliable method of contraception.

## Add to Home Screen & Offline Use

- **iPhone / iPad (Safari):** Tap **Share** → **Add to Home Screen** → enable **Open as Web App** → **Add**.
- **Android (Chrome):** Open the **⋮** menu → **Install** or **Add to Home screen**.
- **Single-File Offline HTML:** Press `Ctrl+S` / `⌘S` or open **?** → **Download offline HTML**. That downloaded file runs standalone via `file://` and never updates itself.
- **Updates:** Regular browser visits and directory launches check for updates automatically. Installed Home Screen apps update only when you tap **Check for updates and install** inside **?**.

## Languages

Full core experience in **18 languages** with automatic browser-language detection (falling back to English when the primary language is unsupported).

## Privacy & Analytics

- Your cycle logs, notes, flow entries, and PIN hashes **never leave your device**.
- On the public GitHub Pages URL (`https://peterkuo.github.io/cycle-private/`), only aggregate page views are counted via [GoatCounter](https://www.goatcounter.com/help/privacy) at path `/cycle-private/`, with URL query parameters, hashes, and offline/local usage excluded.

## Development & Verification

```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

## Author & License

I write under the pen name **TaiOne**, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they’ll bring Taiwan a little closer to your heart.

Licensed under the [MIT License](./LICENSE).
