/** Backend business error codes this app branches on.
 *
 *  Only codes that drive distinct UI behaviour belong here — everything else is
 *  rendered from the envelope's own message. The backend's rule is that its
 *  constant set is exactly what clients can observe, so a code absent here is
 *  either never emitted or needs no special handling.
 */

/** Generic validation failure — the envelope message names the offending field. */
export const CODE_VALIDATION = 40000;

/** Human verification ran and did not pass. Recoverable: the widget issues a
 *  fresh token, so the user should try again. */
export const CODE_CAPTCHA_FAILED = 40021;

/** Sensitive-operation (e.g. third-party unbind) password check failed. The
 *  backend offers no set-initial-password endpoint, so the email-code reset
 *  flow (/reset, which can target `other_mail`) is the only passwordless exit
 *  for a forgotten password. */
export const CODE_PASSWORD_INVALID = 40105;
export const CODE_UNKNOWN_IDENTIFIER = 40106;
export const CODE_VERIFICATION_EXPIRED = 40011;

/** An email address is already taken. The alumni flow reuses this for both
 *  `login_email` and `personal_email` — the outcome a client must handle is the
 *  same, so the backend deliberately did not mint a second code. It follows that
 *  the frontend cannot tell which of the two addresses collided. */
export const CODE_EMAIL_ALREADY_REGISTERED = 40901;

/** The student id already has an account. */
export const CODE_STUDENT_ID_OCCUPIED = 40902;

/** A `recover` approval found no account for the ticket's student id — the
 *  account disappeared or the data drifted since the ticket was filed. The
 *  review queue must be refreshed before acting again. */
export const CODE_ALUMNI_ACCOUNT_MISSING = 40900;

/** The account's `other_mail` binds are at the cap (2). Surfaced when a
 *  `recover` approval tries to bind another one, or when `PUT /admin/users/:id`
 *  is asked to bind a personal email onto a full account. */
export const CODE_ALUMNI_BOUND_EMAIL_LIMIT = 40905;

/** The student id already has a ticket awaiting review. Distinct from 40901/40902:
 *  nothing is registered yet, the earlier application is simply still open. */
export const CODE_ALUMNI_REQUEST_PENDING = 40906;

/** A verdict was already recorded — typically a double click, or a colleague who
 *  ruled on the same ticket first. */
export const CODE_REQUEST_REVIEWED = 42204;

/** A well-formed request whose state transition is refused (42200): for a
 *  registration request, an applicant who may no longer hold a client or a cap
 *  reached; the message says which. */
export const CODE_VALIDATION_FAILED = 42200;

/** Rate limiting — the request limiter and account lockout share this one code
 *  because the client's duty is identical: back off. The response carries HTTP
 *  429 plus a `Retry-After` header. */
export const CODE_RATE_LIMITED = 42900;

/** Unhandled backend failure. A retry as-is is meaningful — the user did
 *  nothing wrong and a second attempt can succeed. */
export const CODE_INTERNAL = 50000;

/** A backend dependency is unreachable. Distinct from
 *  CODE_ALUMNI_REQUEST_UNAVAILABLE (50301), which covers only the alumni
 *  request channel's captcha secret / Cloudflare. */
export const CODE_DEPENDENCY_UNAVAILABLE = 50300;

/** The request channel cannot accept submissions at all: no captcha secret is
 *  configured, or Cloudflare is unreachable.
 *
 *  The opposite of CODE_CAPTCHA_FAILED and must not be confused with it. Here the
 *  check could not be performed, so asking the user to solve the challenge again
 *  is meaningless — the entry point should be hidden instead. */
export const CODE_ALUMNI_REQUEST_UNAVAILABLE = 50301;
