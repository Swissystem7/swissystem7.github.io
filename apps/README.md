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

## להוסיף אפליקציה

1. מוסיפים רשומה ב־`apps/assetlinks.config.json` (שם חבילה מיד; טביעה כשתהיה).
2. `npm run build:assetlinks`
3. `npm test` — ה־GATE ירוק רק כשהטביעה אמיתית והקובץ חודש.
4. עושים commit לשני הקבצים (הקונפיג + הפלט) יחד.

## הגשה

הריפו מכיל `.nojekyll`, כך ש־GitHub Pages מגיש את הקבצים כמו שהם, בלי סינון Jekyll — תיקיית `.well-known` מוגשת ישירות ואין צורך ב־`_config.yml` עם include. ‏(אם `.nojekyll` יוסר בעתיד, צריך להוסיף `_config.yml` עם `include: [".well-known"]`.) סוג התוכן לקבצי `.json` בדומיין הזה הוא `application/json; charset=utf-8` — אומת חי מול קובץ JSON קיים באותו דומיין (TrainerHub/play.config.json), ובמקומי מול שרת סטטי. אחרי מיזוג, האימות הסופי הוא `https://swissystem7.github.io/.well-known/assetlinks.json` בדפדפן/curl.
