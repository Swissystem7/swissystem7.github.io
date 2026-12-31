# Digital Asset Links — שורש הדומיין

כל האפליקציות תחת `swissystem7.github.io/<repo>/` חולקות קובץ אחד: `/.well-known/assetlinks.json` בשורש הדומיין, שמגיש הריפו הזה. קובץ בתוך ריפו של פרויקט לא יאומת על ידי Android — רק השורש נחשב.

## איך זה בנוי

- `apps/assetlinks.config.json` — רשומת קונפיג לכל אפליקציה: `app`, ‏`packageName`, ‏`sha256Fingerprint` (טביעת מפתח החתימה של Play App Signing, בפורמט AA:BB:...).
- `tools/build-assetlinks.js` — המחולל: `npm run build:assetlinks`. מאמת כל רשומה ובונה את `.well-known/assetlinks.json` כמערך של statements, אחד לכל אפליקציה מושלמת. אפשר גם להזין רשומות ממשתנה הסביבה `ASSETLINKS_APPS_JSON` (מערך JSON).
- `.well-known/assetlinks.json` — הפלט. **לא קיים בריפו עד שיש טביעה אמיתית ראשונה** (ראה כללים). כשהוא ייווצר — לא עורכים אותו ידנית; מריצים את המחולל ועושים commit לשניהם יחד.

## כללים

- **אין טביעות מומצאות, ואין קובץ ריק.** טביעה אמיתית נוצרת רק כשאפליקציה נרשמת ב־Play ו־Play App Signing מופעל. כל עוד אין אף טביעה אמיתית, המחולל **לא יוצר את הקובץ בכלל** — האתר חי מחזיר 404 בנתיב הזה, וזה המצב הנכון. קובץ assetlinks חי עם ערך מומצא או ריק על אתר הפורטפוליו הציבורי גרוע מכלום (כלל הבעלים, 2026-12-31).
- רשומה עם `sha256Fingerprint` ריק היא **pending**: האפליקציה הוחלטה (יש שם חבילה) אבל הטביעה עוד לא קיימת. המחולל מדווח עליה בשם ויוצא בקוד 1; בדיקת ה־GATE ב־`test/assetlinks.test.js` נשארת אדומה עד שכל הרשומות מושלמות והקובץ נוצר. זה בכוונה — האדום הוא האות שהקישור עדיין לא חי.
- רשומה פגומה (פורמט טביעה שגוי, שם חבילה שגוי, שם חבילה כפול) היא שגיאה קשה: המחולל לא כותב כלום.

## להוסיף אפליקציה (שנייה, שלישית, ...)

אותו נוהל לכל אפליקציה נוספת — הקובץ בשורש הוא אחד, והרשומות מצטברות:

1. מוסיפים רשומה ב־`apps/assetlinks.config.json`: ‏`app` (שם קצר), `packageName` (ה־applicationId מתוך אריזת האפליקציה עצמה — לא מנחשים), `sha256Fingerprint` ריק עד שהטביעה האמיתית קיימת.
2. `npm run build:assetlinks`
3. `npm test` — ה־GATE ירוק רק כשכל הטביעות אמיתיות והקובץ חודש.
4. עושים commit לשני הקבצים (הקונפיג + הפלט) יחד.

## איפה בדיוק נכנסת כל טביעה

לכל אפליקציה מפתח חתימה **משלה** ב־Play, ולכן טביעה **משלה** — אין טביעה משותפת. המקור הוא תמיד אותו מקום ב־Play Console של אותה אפליקציה: ‏Release ← Setup ← App integrity ← ‏"Play app signing" ← ‏SHA-256 certificate fingerprint. (אם Play App Signing כבוי לאפליקציה מסוימת — הטביעה היא של ה־keystore המקומי שלה, מ־`keytool -list -v`.)

| אפליקציה | packageName | הרשומה בקונפיג | מצב |
|---|---|---|---|
| TrainerHub | `com.swissystem.trainerhub` | `apps[0].sha256Fingerprint` | ממתינה — אין AAB/Play App Signing עדיין |
| MelodyMath | `com.swissystem.melodymath` | `apps[1].sha256Fingerprint` | ממתינה — יש AAB חתום מקומית; הטביעה שתיכנס היא של Play App Signing אחרי ההפעלה ב־Console, לא של ה־keystore המקומי (alias ‏`melodymath`) |
| ShirAmiram | `com.swissystem.shiramiram` | `apps[2].sha256Fingerprint` | ממתינה — **שם החבילה מוצע, לא מאושר**: נגזר מהמוסכמה `com.swissystem.*`; אבירן מאשר אותו כשייצור את האפליקציה ב־Play. אם ייבחר שם אחר, מעדכנים את הרשומה הזו ואת `twa-manifest.json` בריפו ShirAmiram לפני כל בנייה |

שם החבילה של MelodyMath נקבע מהקוד שלו: `android/twa-manifest.json` בריפו MelodyMath, שדה `packageId`.

## הגשה

הריפו מכיל `.nojekyll`, כך ש־GitHub Pages מגיש את הקבצים כמו שהם, בלי סינון Jekyll — תיקיית `.well-known` מוגשת ישירות ואין צורך ב־`_config.yml` עם include. ‏(אם `.nojekyll` יוסר בעתיד, צריך להוסיף `_config.yml` עם `include: [".well-known"]`.) סוג התוכן לקבצי `.json` בדומיין הזה הוא `application/json; charset=utf-8` — אומת חי מול קובץ JSON קיים באותו דומיין (TrainerHub/play.config.json), ובמקומי מול שרת סטטי. אחרי מיזוג, האימות הסופי הוא `https://swissystem7.github.io/.well-known/assetlinks.json` בדפדפן/curl.
