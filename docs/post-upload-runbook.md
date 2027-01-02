# רונבוק אחרי העלאה — מה בודקים אחרי כל אפליקציה

הצינור שאחרי ההעלאה ל־Play: אחרי שכל אפליקציה עולה, עוברים על חלק א׳ לפי הסדר, ומעדכנים את טבלת המעקב בחלק ב׳. הערכים המדויקים לכל אפליקציה (כתובת פתיחה, גרסה, עמוד פרטיות) מרוכזים בטבלת העזר שבחלק א׳ — כולם מהמניפסט וממסמך ההגשה של אותה אפליקציה. סדר הישיבה עצמו ב־`docs/play-sitting.md`; התשובות לטפסים ב־`docs/store-console-sheet.md` וב־`docs/play-submission.md` של כל אפליקציה.

## חלק א׳ — בדיקות אחרי כל העלאה

1. **הגרסה הנכונה עלתה.** ב־Play Console, במסלול הסגור של האפליקציה, לוודא שה־AAB שעלה הוא הגרסה הצפויה: ‏versionCode ‏**1** (בכל 13 האפליקציות, לפי המניפסט של כל אחת). אם עלה קובץ אחר — עוצרים כאן, לא ממשיכים לצעד הטביעה.
2. **רשומת הטביעה עם טביעת Play App Signing.** זאת הטביעה שהמכשיר בודק בפועל כשהאפליקציה נפתחת. לוקחים אותה מ־Play Console ‏← App integrity ‏← **App signing key certificate** — **לא** מהבלוק של Upload key certificate (זו טביעה אחרת; כך גם בצעד הטביעה של `play-sitting.md`). מעדכנים את רשומת האפליקציה ב־`.well-known/assetlinks.json`: ב־12 האפליקציות שבדומיין המשותף — דרך פקודת ה־`set-fingerprint` בריפו הזה ו־PR, כרגיל; ל־ParkWiz הרשומה נוצרת כאן לראשונה; ל־MelodyMath צריך את הרשומה **גם** בדומיין שלה (`melodymath.vercel.app`), כי הרשומה בדומיין המשותף לא מספיקה לה. רשומה חסרה או עם הטביעה הלא־נכונה = האפליקציה תיפתח כ־Custom Tab עם סרגל דפדפן.
3. **פתיחה נקייה במכשיר.** מתקינים מהמסלול הסגור ובודקים שני דברים: האפליקציה נפתחת **בלי סרגל כתובת**, והעמוד שנפתח הוא בדיוק ה־startUrl מהמניפסט של האפליקציה (הכתובת המלאה בטבלת העזר למטה — שימו לב במיוחד ל־ParkWiz, שנפתחת על עמוד השוואת הפיילוט, ול־ReservistGapGuide, שנפתחת על עמוד הלמידה בשטח).
4. **עמוד הפרטיות חי מהמכשיר.** פותחים את הכתובת שבטבלת העזר (זו שבדף ההגשה) מהטלפון ומוודאים שהיא מחזירה את העמוד (200) — לא שגיאה ולא הפניה שבורה.
5. **הטפסים תואמים את דף ההגשה.** דירוג התוכן, קהל היעד ו־Data safety כפי שהוגשו בקונסול תואמים שורה־מול־שורה את `docs/store-console-sheet.md` (ובעומק — את `docs/play-submission.md` של האפליקציה). סטייה שמתגלה כאן מתקנים בטופס, לא במסמך.
6. **כשמשהו לא עובד.** איפה רואים את השגיאה: Play Console ‏← **App bundle explorer** (מה בדיוק עלה) ו־**Pre-launch report** (קריסות ובעיות במכשירי הבדיקה של גוגל). מה **לא** עושים: לא מעלים AAB חדש לפני שמבינים את הכשל (כל העלאה מעלה versionCode ומטשטשת את ההשוואה), ולא מחליפים טביעה בלי לדעת איזה keystore חתם על ה־AAB שעלה — ה־keystore לא נמצא באף ריפו, ואיבוד שלו פירושו איבוד היכולת לעדכן את האפליקציה (כך ב־`play-sitting.md`, צעד 8).

### טבלת עזר — הערכים המדויקים לכל אפליקציה

| אפליקציה | חבילה | versionCode צפוי | startUrl (העמוד שנפתח) | עמוד פרטיות | רשומת assetlinks — מצב ומה נדרש |
|---|---|---|---|---|---|
| MelodyMath | com.swissystem.melodymath | 1 | https://melodymath.vercel.app/?utm_source=pwa&utm_medium=app | https://melodymath.vercel.app/privacy.html | קיימת בדומיין המשותף בלבד — לפרסם גם בדומיין שלה, עם טביעת App Signing |
| TrainerHub | com.swissystem.trainerhub | 1 | https://swissystem7.github.io/TrainerHub/ | https://swissystem7.github.io/TrainerHub/privacy.html | קיימת עם טביעת ההעלאה — להחליף לטביעת App Signing |
| ShirAmiram | com.swissystem.shiramiram | 1 | https://swissystem7.github.io/ShirAmiram/ | https://swissystem7.github.io/ShirAmiram/privacy.html | קיימת עם טביעת ההעלאה — להחליף לטביעת App Signing |
| ScoutAI | com.swissystem.scoutai | 1 | https://swissystem7.github.io/ScoutAI/index.html | https://swissystem7.github.io/ScoutAI/privacy.html | קיימת עם טביעת ההעלאה — להחליף לטביעת App Signing. שימו לב: ה־TWA חותם ב־keystore משלו (כך במסמך ההגשה) — הטביעה שמפרסמים היא זו שב־App integrity של האפליקציה הזו |
| ParkWiz | com.swissystem.parkwiz | 1 | https://swissystem7.github.io/ParkWiz/pilot-compare.html | https://swissystem7.github.io/ParkWiz/privacy.html | **אין רשומה** — נוצרת לראשונה בצעד 2, עם טביעת App Signing |
| PeerEd | com.swissystem.peered | 1 | https://swissystem7.github.io/PeerEd/ | https://swissystem7.github.io/PeerEd/privacy.html | קיימת עם טביעת ההעלאה — להחליף לטביעת App Signing |
| ConcertBoard | com.swissystem.concertboard | 1 | https://swissystem7.github.io/ConcertBoard/ | https://swissystem7.github.io/ConcertBoard/privacy.html | קיימת עם טביעת ההעלאה — להחליף לטביעת App Signing |
| AlbumScan | com.swissystem.albumscan | 1 | https://swissystem7.github.io/AlbumScan/ | https://swissystem7.github.io/AlbumScan/privacy.html | קיימת עם טביעת ההעלאה — להחליף לטביעת App Signing |
| KinectLearn | com.swissystem.kinectlearn | 1 | https://swissystem7.github.io/KinectLearn/index.html | https://swissystem7.github.io/KinectLearn/privacy.html | קיימת עם טביעת ההעלאה — להחליף לטביעת App Signing |
| StudentJobs | com.swissystem.studentjobs | 1 | https://swissystem7.github.io/StudentJobs/ | https://swissystem7.github.io/StudentJobs/privacy.html | קיימת עם טביעת ההעלאה — להחליף לטביעת App Signing |
| ReservistGapGuide | com.swissystem.reservistgapguide | 1 | https://swissystem7.github.io/ReservistGapGuide/field-study.html | https://swissystem7.github.io/ReservistGapGuide/privacy.html | קיימת עם טביעת ההעלאה — להחליף לטביעת App Signing |
| EcoExchange | com.swissystem.ecoexchange | 1 | https://swissystem7.github.io/EcoExchange/ | https://swissystem7.github.io/EcoExchange/privacy.html | קיימת עם טביעת ההעלאה — להחליף לטביעת App Signing |
| PartyMatcher | com.swissystem.partymatcher | 1 | https://swissystem7.github.io/PartyMatcher/ | https://swissystem7.github.io/PartyMatcher/privacy.html | קיימת עם טביעת ההעלאה — להחליף לטביעת App Signing |

## חלק ב׳ — מעקב בדיקות סגורות

הכלל (מ־`play-sitting.md`, צעד 7): לכל אפליקציה בנפרד — 12 בודקים שמצטרפים בפועל למסלול הסגור ומריצים אותו 14 יום, לפני שאפשר להגיש לפרודקשן. "יום 14" הוא תאריך חישובי: תאריך פתיחת המסלול + 14 יום. את התאריכים והספירות ממלאים בישיבה; הסטטוס מתחיל ב"טרם התחיל" לכל אחת.

| אפליקציה | תאריך פתיחת המסלול הסגור | 12 בודקים (מאושרים מתוך 12) | יום 14 | סטטוס |
|---|---|---|---|---|
| MelodyMath |  |  |  | טרם התחיל |
| TrainerHub |  |  |  | טרם התחיל |
| ShirAmiram |  |  |  | טרם התחיל |
| ScoutAI |  |  |  | טרם התחיל |
| ParkWiz |  |  |  | טרם התחיל |
| PeerEd |  |  |  | טרם התחיל |
| ConcertBoard |  |  |  | טרם התחיל |
| AlbumScan |  |  |  | טרם התחיל |
| KinectLearn |  |  |  | טרם התחיל |
| StudentJobs |  |  |  | טרם התחיל |
| ReservistGapGuide |  |  |  | טרם התחיל |
| EcoExchange |  |  |  | טרם התחיל |
| PartyMatcher |  |  |  | טרם התחיל |

## לא מתועד

- **רשימות הבודקים עצמן** לא מתועדות בשום מסמך — אבירן מספק את כתובות המייל בישיבה (כך ב־`play-sitting.md`, צעד 7), והטבלה בחלק ב׳ סופרת הצטרפויות, לא שמות.
- **אופן הפרסום של רשומת MelodyMath בדומיין שלה** (`melodymath.vercel.app`) לא מתועד כנוהל: `play-sitting.md` קובע שזה קורה אחרי ההעלאה, אבל לא באיזה מנגנון מתפרסם הקובץ על ה־origin ההוא.
