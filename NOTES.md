# NOTES.md

## Session / Token Management

* The access token is stored in `sessionStorage`.
* `sessionStorage` was chosen so the session survives page refreshes while not persisting indefinitely after the browser tab/session is closed.
* On app load, `AuthContext` checks for the stored token and calls `/auth/me` to restore and validate the session.
* After login, the token returned in the login response is stored and the centralized API client sends it as `Authorization: Bearer <token>` for authenticated requests.
* A `401` response clears the token and ends the session.
* Logout calls `/auth/logout`, then clears the stored token and user state.

## Chart Performance

* Individual produces are rendered using HTML Canvas instead of creating a DOM element for every marker.
* Produce timestamps are parsed and flattened before rendering.
* Markers are sorted by timestamp, and binary search is used to find the nearest marker during hover instead of scanning all markers.
* No markers are downsampled, so FAIL markers are never hidden.
* This approach keeps the DOM small and is intended to remain responsive with the 10,000–20,000 individual produces returned by the backend.

## Time and Hourly Bucketing

* The backend uses UTC and the UI displays `Asia/Kolkata` (IST).
* Shift dates/times are interpreted in IST and converted to UTC before API requests.
* API timestamps are converted back to IST for display.
* Timeline segments are split at hourly boundaries and their durations are added to the appropriate hourly bucket.
* Production counts are summed across part models for each hour.
* Ideal and actual cycle time values are matched to their hourly `bucket_start`.

## Assumptions / Scope

* The backend provides tiled, non-overlapping timeline segments, so no overlap resolution is performed.
* Individual produces are flattened across all response buckets because their order is not guaranteed.
* Future hours in an in-progress shift are left empty.
* Out-of-scope features were not implemented, including auto-refresh, exports, segment classification dialogs, pan, and multi-machine/asset drill-down.

## Running

```bash
npm install
```

Create `.env`:

```env
VITE_API_BASE_URL=https://fractaldmsdev.centralindia.cloudapp.azure.com
```

Then run:

```bash
npm run dev
```
