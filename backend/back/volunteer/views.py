from django.db import transaction
from decimal import Decimal
import datetime
from django.http import JsonResponse, HttpResponseBadRequest, HttpResponseNotAllowed, HttpResponse
from django.views.decorators.http import require_GET, require_POST
from django.views.decorators.csrf import csrf_exempt
from django.db.models import F, Value as V, CharField
from .models import VolunteerHours, Student, Supervisor, UserAccount
from django.utils import timezone
from django.db.models.functions import Concat
import json
import logging
import bcrypt  # pip install bcrypt
from django.contrib.auth.hashers import check_password, identify_hasher
from django.conf import settings
from django.db import connection


from .models import Student, Supervisor, UserAccount

logger = logging.getLogger(__name__)


_have_bcrypt = True
@csrf_exempt
def _hash_password(password: str) -> str:
    """
    Hash the password. If bcrypt is available use it and return the bcrypt hash
    string (utf-8). Otherwise use Django's make_password (default hasher).
    """
    if _have_bcrypt:
        hashed = bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt())
        return hashed.decode("utf-8")
    
@csrf_exempt
def create_account(request):
    """
    POST /api/create-account/
    Body (json): {
      "email": "...",
      "password": "...",
      "first_name": "...",        # optional
      "last_name": "...",         # optional
      "grade_level": 10,          # optional integer (or string numeric)
      "phone": "..."              # optional
    }

    Behavior:
    - Validates email (must end with .edu) and password (>=8 chars).
    - Attempts to find an existing Student by email (case-insensitive).
    - If no Student exists, will create a new Student record using provided fields.
    - Ensures no existing UserAccount exists for the Student (or Supervisor with same email).
    - Creates a new UserAccount linked to the Student.
    - Returns 201 with {"success": True, "user_id": <id>} on success.
    """
    if request.method != "POST":
        return HttpResponseNotAllowed(permitted_methods=["POST"])

    try:
        payload = json.loads(request.body.decode("utf-8") or "{}")
    except json.JSONDecodeError:
        return HttpResponseBadRequest("Invalid JSON body")

    email = (payload.get("email") or "").strip()
    password = payload.get("password") or ""

    # Basic validations
    if not email or not email.lower().endswith(".edu"):
        return JsonResponse({"error": "valid .edu email is required"}, status=400)

    if not password:
        return JsonResponse({"error": "password is required"}, status=400)

    if len(password) < 8:
        return JsonResponse({"error": "password must be at least 8 characters"}, status=400)

    # Optional fields for creating Student
    first_name = (payload.get("first_name") or "").strip() or None
    last_name = (payload.get("last_name") or "").strip() or None
    phone = (payload.get("phone") or "").strip() or None

    # Normalize grade_level: accept int or numeric string; if empty -> None
    grade_level_raw = payload.get("grade_level", None)
    grade_level = None
    if grade_level_raw is not None and grade_level_raw != "":
        try:
            # allow string numbers too
            grade_level = int(grade_level_raw)
        except (ValueError, TypeError):
            return JsonResponse({"error": "grade_level must be an integer"}, status=400)

    try:
        # Use transaction to ensure student + useraccount are created atomically
        with transaction.atomic():
            # Try to find existing Student
            student = Student.objects.filter(email__iexact=email).first()
            supervisor = None

            if not student:
                # Try to find supervisor with the same email
                supervisor = Supervisor.objects.filter(email__iexact=email).first()

            # If neither student nor supervisor exists, create a new Student from provided data
            if not student:
                # Create student record
                try:
                    student = Student.objects.create(
                        first_name=first_name or "",
                        last_name=last_name or "",
                        email=email,
                        phone=phone,
                        grade_level=grade_level,
                        created_at=timezone.now(),
                    )
                except InterruptedError as ie:
                    logger.exception("InterruptedError creating Student: %s", ie)
                    return JsonResponse({"error": "unable to create student (possible duplicate email)"}, status=400)

            # If supervisor exists and also has a UserAccount, disallow creating an account for same email
            if supervisor:
                sup_account_exists = UserAccount.objects.filter(supervisor=supervisor).exists()
                if sup_account_exists:
                    return JsonResponse({"error": "An account already exists for this supervisor"}, status=400)

            # Ensure no existing UserAccount for this student
            if UserAccount.objects.filter(student=student).exists():
                return JsonResponse({"error": "An account already exists for this student"}, status=400)

            # Hash the password
            hashed = _hash_password(password)
            algo = "bcrypt" if _have_bcrypt else "django_default"

            # Create the UserAccount linked to the student
            ua = UserAccount(
                student=student,
                supervisor=None,
                hashed_password=hashed,
                password_algo=algo,
                is_active=True,
            )
            ua.save()

            return JsonResponse({"success": True, "user_id": ua.id}, status=201)

    except Exception as exc:
        logger.exception("Failed to create account: %s", exc)
        return JsonResponse({"error": "internal server error"}, status=500)
    
@csrf_exempt
@require_POST
def api_auth_login(request):
    """
    POST { email, password }
    On success: sets session and returns { success: True, user: { id, role, email, name } }

    This version includes additional runtime diagnostics to help identify why
    check_password is returning False even when the DB-level bcrypt/crypt check
    shows the plaintext matches the stored hash.

    Notes:
    - Detailed debug output and raw-verification checks are only returned/logged when
      settings.DEBUG is True to avoid leaking sensitive info in production.
    - If a mismatch is detected between pgcrypto's crypt(...) verification and Django's
      check_password, you likely need to enable a compatible hasher in settings.PASSWORD_HASHERS
      (e.g. BCryptPasswordHasher / BCryptSHA256PasswordHasher) or re-hash passwords via Django.
    """
    try:
        payload = json.loads(request.body.decode('utf-8'))
    except Exception:
        return HttpResponseBadRequest("Invalid JSON body")

    email = (payload.get('email') or '').strip()
    password = payload.get('password') or ''

    if not email or not password:
        return HttpResponseBadRequest("email and password are required")

    # Try student first
    student = Student.objects.filter(email__iexact=email).first()
    acct = None
    role = None
    name = None
    owner_id = None

    if student:
        acct = UserAccount.objects.filter(student_id=student.student_id).first()
        role = 'student'
        name = student.full_name()
        owner_id = student.student_id
    else:
        supervisor = Supervisor.objects.filter(email__iexact=email).first()
        if supervisor:
            acct = UserAccount.objects.filter(supervisor_id=supervisor.supervisor_id).first()
            role = 'supervisor'
            name = supervisor.full_name()
            owner_id = supervisor.supervisor_id

    if not acct:
        # Avoid revealing whether email exists
        return JsonResponse({'error': 'Invalid credentials'}, status=401)

    stored = acct.hashed_password or ''

    # Primary check using Django
    verified = False
    try:
        verified = check_password(password, stored)
    except Exception as e:
        # Could be an unrecognized hash format; we'll gather more diagnostics below
        logger.debug("check_password raised: %s", e)

    # If primary check fails, try some fallbacks / diagnostics (only when DEBUG)
    debug_info = {}
    if not verified:
        # 1) Try trimming whitespace (common CSV/import issue)
        try:
            if password.strip() != password:
                debug_info['trimmed_attempt'] = True
                try:
                    verified = check_password(password.strip(), stored)
                    debug_info['trimmed_verified'] = bool(verified)
                except Exception as e:
                    debug_info['trimmed_error'] = str(e)
        except Exception:
            pass

        # 2) Ask Django what hasher it identifies (if possible)
        try:
            debug_info['identify_hasher'] = None
            try:
                hasher = identify_hasher(stored)
                debug_info['identify_hasher'] = hasher.algorithm
            except Exception as e:
                debug_info['identify_hasher_error'] = str(e)
        except Exception:
            pass

        # 3) Verify using Postgres pgcrypto crypt(...) on the server side (if available)
        try:
            with connection.cursor() as cur:
                cur.execute(
                    "SELECT (hashed_password = crypt(%s, hashed_password)) AS verified FROM user_accounts WHERE id = %s",
                    [password, acct.id]
                )
                row = cur.fetchone()
                debug_info['pgcrypto_verified'] = bool(row[0]) if row is not None else False
        except Exception as e:
            debug_info['pgcrypto_error'] = str(e)

        # 4) Attempt direct bcrypt check if bcrypt library available and hash looks like bcrypt ($2a$/$2b$/$2y$)
        try:
            if stored.startswith(('$2a$', '$2b$', '$2y$')):
                try:
                    import bcrypt
                    debug_info['bcrypt_lib_available'] = True
                    try:
                        bcrypt_ok = bcrypt.checkpw(password.encode('utf-8'), stored.encode('utf-8'))
                        debug_info['bcrypt_checkpw'] = bool(bcrypt_ok)
                        if bcrypt_ok:
                            verified = True
                    except Exception as be:
                        debug_info['bcrypt_checkpw_error'] = str(be)
                except Exception as be2:
                    debug_info['bcrypt_lib_available'] = False
                    debug_info['bcrypt_import_error'] = str(be2)
        except Exception:
            pass

    # If still not verified, return safe error; include debug info only in DEBUG mode/logs
    if not verified:
        if settings.DEBUG:
            # Log full debug info server-side (does not return stored hash by default to client).
            logger.debug("Auth debug for email=%s owner_id=%s: stored_len=%s, debug=%s",
                         email, owner_id, len(stored), debug_info)
            # Return limited debug to client when DEBUG (helpful while troubleshooting in dev)
            return JsonResponse({
                'error': 'Invalid password',
                'debug': debug_info,
            }, status=401)
        else:
            # In production, don't leak internals
            logger.warning("Failed login for email=%s (password check failed)", email)
            return JsonResponse({'error': 'Invalid password'}, status=401)

    # Success: create minimal session representation
    user_obj = {
        'id': str(owner_id),
        'role': role,
        'email': email,
        'name': name,
    }
    request.session['user'] = user_obj
    request.session.modified = True

    return JsonResponse({'success': True, 'user': user_obj})


@require_GET
def api_auth_session(request):
    """
    GET -> returns { user } if logged in, otherwise 204 No Content
    """
    user = request.session.get('user')
    if not user:
        return JsonResponse({}, status=204, safe=False)
    return JsonResponse({'user': user})


@csrf_exempt
@require_POST
def api_auth_logout(request):
    """
    POST -> logs out (clears session)
    """
    try:
        request.session.flush()
    except Exception:
        pass
    return JsonResponse({'success': True})


# ---------- Entries / teacher endpoints ----------
@require_POST
@csrf_exempt  # remove this if you handle CSRF tokens properly from the frontend
def verify_volunteer_log(request):
    # Ensure JSON body
    if not request.content_type or "application/json" not in request.content_type:
        return HttpResponseBadRequest("Expected 'application/json' content type")

    try:
        payload = json.loads(request.body.decode("utf-8"))
    except (ValueError, json.JSONDecodeError):
        return HttpResponseBadRequest("Invalid JSON body")

    log_id = payload.get("log_id")
    status = payload.get("status") or payload.get("verification") or payload.get("verification_status")

    if log_id is None:
        return HttpResponseBadRequest("Missing required field: log_id")
    if not isinstance(log_id, int) and not (isinstance(log_id, str) and log_id.isdigit()):
        return HttpResponseBadRequest("log_id must be an integer or numeric string")
    log_id = int(log_id)

    if status is None:
        return HttpResponseBadRequest("Missing required field: status (approved or rejected)")
    status = str(status).strip().lower()
    if status not in ("approved", "rejected"):
        return HttpResponseBadRequest("status must be either 'approved' or 'rejected'")

    try:
        if status == "approved":
            updated = VolunteerHours.objects.filter(pk=log_id).update(verified=True)
        else:  # rejected
            # Use F to append without race conditions (NULL-safe via Coalesce in DB if needed)
            # If notes can be NULL, F('notes') + 'rejected ' may produce NULL behavior on some DBs;
            # Django will translate addition into SQL string concatenation for supported DB backends.
            # If you need to guard against NULL in notes, do a conditional update:
            obj = VolunteerHours.objects.filter(pk=log_id)
            # Preferred: perform DB-level concatenation using Coalesce via Func if needed.
            # Simpler: load, modify, save (safe for single-row edits):
            if obj.exists():
                vh = obj.first()
                vh.notes = (vh.notes or "") + "rejected "
                vh.save(update_fields=["notes"])
                updated = 1
            else:
                updated = 0

        if updated == 0:
            return JsonResponse({"success": False, "error": "No record updated (log_id not found)"}, status=404)

        return JsonResponse({"success": True, "updated_rows": updated})
    except Exception as e:
        # log exception in your real code; don't expose internal errors in production
        return JsonResponse({"success": False, "error": "unexpected error", "detail": str(e)}, status=500)

@require_GET
def teacher_entries(request):
    """
    Returns volunteer hour entries with student info.
    Optional filter: ?status=pending|approved|rejected
      We’ll interpret: pending = verified=False
                       approved = verified=True and notes not like 'rejected' (simple demo)
                       rejected = verified=True and notes contains 'rejected'
    Adjust to your real status logic as needed.
    """
    status = (request.GET.get("status") or "all").lower()
    qs = (
        VolunteerHours.objects
        .select_related("student")
        .annotate(
            id_alias=F("log_id"),
            studentId=F("student__student_id"),
            studentName=Concat(
                F("student__first_name"),
                V(" "),
                F("student__last_name"),
                output_field=CharField()
            ),
            description=F("activity"),
        )
        .values(
            "id_alias",
            "studentId",
            "studentName",
            "organization",
            "description",
            "hours",
            "date",
            "notes",
            "verified",
        )
    )

    if status == "pending":
        qs = qs.filter(verified=False)
    elif status == "approved":
        qs = qs.filter(verified=True).exclude(notes__icontains="rejected")
    elif status == "rejected":
        qs = qs.filter(verified=True, notes__icontains="rejected")

    data = []
    for r in qs:
        data.append({
            "id": str(r["id_alias"]),
            "studentId": str(r["studentId"]),
            "studentName": r["studentName"],
            "organization": r["organization"] or "",
            "description": r["description"] or "",
            "hours": float(r["hours"]),
            "date": r["date"].isoformat(),
            "status": "approved" if r["verified"] and not (r["notes"] or "").lower().__contains__("rejected")
                      else ("rejected" if r["verified"] else "pending"),
            "notes": r["notes"] or "",
          })
    return JsonResponse({"entries": data}, status=200, safe=False)


@csrf_exempt
@require_POST
def api_student_create_entry(request):
    """
    POST /api/student/entries
    Body: { organization, description, hours, date }
    - Requires a logged-in student in request.session['user'] with role == 'student'
    - Creates a new row in volunteer_hours and returns the created entry as JSON (same shape as api_teacher_entries)
    """
    # Check session user
    user = request.session.get('user')
    if not user:
        return JsonResponse({'error': 'Authentication required'}, status=401)
    if user.get('role') != 'student':
        return JsonResponse({'error': 'Only students may create entries'}, status=403)

    try:
        payload = json.loads(request.body.decode('utf-8'))
    except Exception:
        return HttpResponseBadRequest("Invalid JSON body")

    organization = (payload.get('organization') or payload.get('activity') or '').strip()
    description = (payload.get('description') or '').strip()
    hours_raw = payload.get('hours')
    date_str = payload.get('date')

    if not organization or not description or hours_raw in (None, '') or not date_str:
        return HttpResponseBadRequest("organization, description, hours, and date are required")

    # Parse/validate hours and date
    try:
        hours = Decimal(str(hours_raw))
    except Exception:
        return HttpResponseBadRequest("Invalid hours value")

    try:
        # Expecting ISO date 'YYYY-MM-DD'
        date_obj = datetime.date.fromisoformat(date_str)
    except Exception:
        return HttpResponseBadRequest("Invalid date format; expected YYYY-MM-DD")

    student_id = int(user.get('id'))

    # Insert into volunteer_hours (wrapped in transaction)
    try:
        with transaction.atomic():
            v = VolunteerHours.objects.create(
                student_id=student_id,
                supervisor_id=None,
                activity=description,
                organization=organization,
                hours=hours,
                date=date_obj,
                notes='',
                verified=False
            )
    except Exception as e:
        # In production avoid returning exception details; for now send a generic error
        return JsonResponse({'error': 'failed to create entry', 'detail': str(e)}, status=500)

    # Build response in the same normalized shape api_teacher_entries returns
    student = Student.objects.filter(student_id=student_id).first()
    student_name = student.full_name() if student else ''

    resp = {
        'id': v.log_id,
        'student_id': v.student_id,
        'studentName': student_name,
        'organization': v.organization or v.activity or '',
        'description': v.activity or v.organization or '',
        'hours': float(v.hours),
        'date': v.date.isoformat(),
        'status': 'approved' if v.verified else 'pending',
        'notes': v.notes or '',
        'verifiedBy': None,
    }
    return JsonResponse(resp, status=201)


@require_GET
def check_email(request):
    # Read email from query string: /check-email?email=test@gmail.com
    email = request.GET.get("email")

    if not email:
        return JsonResponse({"error": "Email query parameter is required"}, status=400)

    # Check Student table
    student_exists = Student.objects.filter(email=email).exists()

    # Check Supervisor table
    supervisor_exists = Supervisor.objects.filter(email=email).exists()

    # Check UserAccount table (email stored in related models)
    user_exists = (
        UserAccount.objects.filter(student__email=email).exists() or
        UserAccount.objects.filter(supervisor__email=email).exists()
    )

    in_use = student_exists or supervisor_exists or user_exists
    eduemail = False
    if email[-3:] == "edu":
        eduemail = True
    return JsonResponse({"in_use": in_use, "eduemail": eduemail}, status=200)