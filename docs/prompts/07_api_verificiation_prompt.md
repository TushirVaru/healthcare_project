# Task: Align the backend with docs/API.md (no feature changes)

## Role
Act as a senior backend engineer. Make the code match the contract. Change behaviour only where docs/API.md specifies it.

## Source of truth
Read `docs/API.md` in full. It is the contract. Also read `docs/sql/002_patient_centred_schema.sql` and `packages/contracts/`.

## Steps

1. **Audit.** For every route registered under `backend/src/modules/`, compare it with `docs/API.md` §4 to §8. Write a table with these columns: method and path, documented (yes/no), implemented (yes/no), response shape matches (yes/no), error codes match (yes/no). Keep the table in your final report.

2. **Fix known mismatches:**
   - Replace `DELETE /admin/assignments` with `POST /admin/assignments/unassign` (API §5.8). Remove the old route and update its tests.
   - `GET /admin/map/logs` and `GET /me/map/logs` must return `{ "data": FeatureCollection }`, not raw GeoJSON. Coordinates stay `[longitude, latitude]`.
   - Health routes (`/health`, `/health/ready`) stay outside the envelope. Confirm this and do not change them.
   - Every error code used in code must exist in the catalogue in `packages/contracts` and in API §2. Remove any code that is not documented. Do not invent codes in route files.
   - Field names must match API §3 exactly (camelCase). Nulls must be returned as documented. Vitals keys are always present, with `null` values when unmeasured.
   - `POST /patient-logs`: `201` for a new log, `200` for a repeated identical request from the same worker.
   - Every list response includes `meta` with `page`, `pageSize` and `total`.

3. **Fill gaps.** Implement any endpoint in API §4 to §8 that is missing, using the module layout already in place (routes, service, repository, tests). If an endpoint is missing, say so in the report.

4. **Contract tests.** Add `backend/test/contract/` with one test file per feature. Each test calls the real route with `app.inject()` and checks the response against the matching Zod schema from `packages/contracts`. Also assert that error responses match the error envelope, with `details` always an array.

5. **Schema check.** Confirm `backend/src/db/schema/` matches `docs/sql/002_patient_centred_schema.sql`. Run the schema diff from prompt 03 and report any difference. Do not add a migration unless the diff shows a real difference. If one is needed, add `0004_*`, never edit `0000` to `0003`.

6. **Update `docs/API.md`:**
   - Set the Status column to `Built` for each endpoint that has passing tests, and leave the rest as `Planned`.
   - Add a changelog line in §0: revision `0.5.1`, today's date, "Aligned backend with contract; unassign route renamed; map responses wrapped in data."
   - Do not change the contract itself unless the code reveals a real problem. If you think the contract is wrong, stop and tell me.

7. **Verify:**
   - `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` all pass.
   - `npm run dev`, then open `/docs` and confirm the routes match API.md.
   - `curl` each of: `POST /api/v1/auth/login`, `GET /api/v1/auth/me`, `GET /api/v1/admin/patients?locality=Koramangala`, `POST /api/v1/admin/assignments/unassign` with an empty array (expect `VALIDATION_ERROR`).

8. **Report back:**
   - The audit table from step 1
   - Every change you made, and why
   - Test and verification output
   - Anything that conflicts with `docs/API.md`, for me to decide

Commit as: `fix(backend): align routes and responses with docs/API.md`