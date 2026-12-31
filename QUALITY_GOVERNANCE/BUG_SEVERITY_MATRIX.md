# Bug Severity Matrix

| Severity | Definition | Examples | Release Impact |
| :--- | :--- | :--- | :--- |
| **CRITICAL** | Data breach, unauthorized access, payment manipulation, severe data corruption | RLS bypass, webhook spoof, secret leak, double booking | **HARD BLOCK** |
| **HIGH** | Major workflow failure, serious data integrity or auth defect | Login broken, failed migration, broken booking flow | **HARD BLOCK** |
| **MEDIUM** | Partial workflow failure or non-critical functional defect | Edge-case validation gap, recoverable UI state bug | Fix or owner-approved deferral |
| **LOW** | Cosmetic UI or minor usability issue | Alignment, typo, minor spacing | Non-blocking |
