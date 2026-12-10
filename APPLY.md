# Apply these changes (work on a new git branch)

## 1. pom.xml dependencies
```xml
<dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-security</artifactId></dependency>
<dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-security-oauth2-resource-server</artifactId></dependency>
```

## 2. Config
- Set the environment variable JWT_SECRET (32+ random characters).
- User.java: add
  `@com.fasterxml.jackson.annotation.JsonIgnore private String passwordHash;`
- MedSutraController: delete `@CrossOrigin(origins = "*")` and the `createUser` method.
- Delete WebConfig.java (it exposes /uploads).

## 3. MedSutraService
Inject `SafetyEngine safety` and `SaltNormalizerService normalizer` through the constructor.
Add this helper:
```java
private String saltFor(ExtractedDocumentDTO.ExtractedItem i) {
    String raw = i.getRawName().trim();
    String known = normalizer.normalizeToSalt(raw);
    return known.equals(raw) ? i.getNormalizedSalt() : known;
}
```
In the item loop, keep Check 1 (unclear) and delete Checks 2 and 3. After the loop (inside the `else`):
```java
var incoming = extracted.getItems().stream()
    .filter(i -> !i.isUnclear() && i.getRawName() != null && !i.getRawName().isBlank())
    .filter(i -> i.getCategory() == null || i.getCategory().equalsIgnoreCase("MEDICATION"))
    .map(i -> new SafetyEngine.Med(i.getRawName().trim(), saltFor(i))).toList();
var active = existingEvents.stream()
    .filter(e -> "MEDICATION".equals(e.getCategory()))
    .map(e -> new SafetyEngine.Med(e.getRawName(), e.getNormalizedSalt())).toList();
rejectionReasons.addAll(safety.check(incoming, active, patient.getKnownAllergies()));
```
Where events are saved, use `saltFor(item)` for medications. Cut the alert message to 500 characters
(the column limit), or a long rejection will crash the save.

## 4. Frontend
- main.jsx: import `AuthGate from './AuthGate.jsx'` and render `<AuthGate />` instead of `<App />`.
- App.jsx: `import { apiFetch } from './api.js';` and replace every `await fetch(` with `await apiFetch(`.
- App.jsx: delete the "Create New Patient Profile" card; show "Switch Patient" and
  "Doctor Cleared Conflict" / verify / edit buttons only when `getSession()?.role === 'DOCTOR'`.
- App.jsx handleUpload (bug fix): after the `res.ok` check add
```js
const result = await res.json();
if (!result.accepted) {
  await fetchSummary(patientId);
  throw new Error(`${result.message}: ${result.reasons.join('; ')}`);
}
```
- index.html: remove the `<img src="C:\Users\...">` line and set the title to MedSutra.
- Put the logo at public/medsutra-logo.png (index.html pointed at a .jpeg).

## 5. Make a doctor account
Register normally, then in Supabase SQL: `update users set role='DOCTOR' where email='...';`
