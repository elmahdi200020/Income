# Setting up Teaching income

## Part 1: put it online (needed once, so your devices can install it)
1. Create a free account at github.com.
2. Create a new repository, for example `income`. Choose **Public** (free hosting needs it). Only the app's code is public, never your students or money.
3. Click **uploading an existing file**, then drag in everything inside this folder, including the `vendor` folder. Click **Commit changes**.
4. Open **Settings > Pages**. Under *Branch* choose `main` and `/ (root)`, then **Save**.
5. After a few minutes your address appears there: `https://YOURNAME.github.io/income/`

## Part 2: install it
- **iPhone:** open the address in Safari, tap Share, then **Add to Home Screen**. Always open it from that icon: Safari and the icon keep separate data.
- **Samsung tablet:** open it in Chrome, tap the menu, then **Add to Home screen** (or Install app).
- **MacBook:** open it in your browser and bookmark it.

Open it once while online. After that it works offline.

## Part 3 (optional): sync between devices
1. At console.firebase.google.com create a project (you can turn Analytics off). Stay on the free Spark plan.
2. **Authentication > Get started > Email/Password > Enable**.
3. **Firestore Database > Create database > Production mode**. Pick a European location.
4. In Firestore open **Rules**, replace the text with the contents of `firestore.rules`, and **Publish**.
5. **Project settings > Your apps > Web** (`</>`). Register the app and copy the `firebaseConfig` values.
6. On GitHub edit `config.js`: replace `null` with those values. In `sw.js` change `income-v1` to `income-v2`. Commit.
7. Open the app twice (the first opening fetches the update). In **Reports > Sync**, choose *Create a new account*. Sign in with the same account on each device.
8. After your account exists, you can stop others signing up: **Authentication > Settings > User actions**, untick *Enable create*.

## Backups
**Reports > Save backup**. On iPhone choose *Save to Files > iCloud Drive*.
