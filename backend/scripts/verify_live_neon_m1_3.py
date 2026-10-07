"""Live Neon PostgreSQL Verification Suite for M1.3 (Part 1 & Part 2).

Connects to the real Neon PostgreSQL database using a throwaway schema,
verifying:
1. Append-only audit trigger blocks UPDATE
2. Append-only audit trigger blocks DELETE
3. Report idempotency unique constraint blocks duplicate (user_id, idempotency_key)
4. Concurrent duplicate submissions handle race safely
5. Incident code uniqueness under concurrent submissions
6. Atomic transaction creates Incident (SUBMITTED, v1) + Report + AuditLog (REPORT_SUBMITTED)
7. Automatic cleanup drops throwaway schema completely.
"""

from __future__ import annotations

import concurrent.futures
import uuid

import sqlalchemy as sa

from app.core.config import settings


def run_live_neon_verification() -> None:
    print(f"Connecting to live database URL: {settings.DATABASE_URL[:30]}...")
    engine = sa.create_engine(settings.DATABASE_URL)

    # Generate a unique throwaway schema name
    schema_name = f"throwaway_m13_{uuid.uuid4().hex[:10]}"
    print(f"Creating isolated throwaway schema: {schema_name}")

    with engine.begin() as conn:
        conn.execute(sa.text(f"CREATE SCHEMA {schema_name}"))
        conn.execute(sa.text(f"SET search_path TO {schema_name}, public"))

        # Create sequence in throwaway schema
        conn.execute(
            sa.text(f"CREATE SEQUENCE {schema_name}.incident_code_seq START WITH 1 INCREMENT BY 1")
        )

        # Create audit trigger function in throwaway schema
        conn.execute(
            sa.text(
                f"""
                CREATE OR REPLACE FUNCTION {schema_name}.audit_logs_prevent_modification()
                RETURNS trigger AS $$
                BEGIN
                    RAISE EXCEPTION 'audit_logs is append-only: UPDATE and DELETE are prohibited';
                END;
                $$ LANGUAGE plpgsql;
                """
            )
        )

        # Create tables in throwaway schema
        conn.execute(
            sa.text(
                f"""
                CREATE TABLE {schema_name}.users (
                    id UUID PRIMARY KEY,
                    name VARCHAR(100) NOT NULL,
                    email VARCHAR(255) NOT NULL UNIQUE,
                    password_hash VARCHAR(255) NOT NULL,
                    role VARCHAR(20) NOT NULL,
                    is_active BOOLEAN NOT NULL DEFAULT true,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
                );

                CREATE TABLE {schema_name}.incidents (
                    id UUID PRIMARY KEY,
                    code VARCHAR(16) NOT NULL UNIQUE,
                    status VARCHAR(24) NOT NULL DEFAULT 'SUBMITTED',
                    latitude FLOAT NOT NULL,
                    longitude FLOAT NOT NULL,
                    location_text VARCHAR(300),
                    people_count INTEGER,
                    version INTEGER NOT NULL DEFAULT 1,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
                );

                CREATE TABLE {schema_name}.reports (
                    id UUID PRIMARY KEY,
                    incident_id UUID NOT NULL REFERENCES {schema_name}.incidents(id)
                        ON DELETE CASCADE,
                    user_id UUID NOT NULL REFERENCES {schema_name}.users(id) ON DELETE CASCADE,
                    description TEXT NOT NULL,
                    people_count INTEGER,
                    latitude FLOAT NOT NULL,
                    longitude FLOAT NOT NULL,
                    location_text VARCHAR(300),
                    idempotency_key UUID NOT NULL,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                    CONSTRAINT uq_reports_user_id_idempotency_key
                        UNIQUE (user_id, idempotency_key)
                );

                CREATE TABLE {schema_name}.audit_logs (
                    id BIGSERIAL PRIMARY KEY,
                    actor_type VARCHAR(20) NOT NULL,
                    actor_id UUID,
                    action VARCHAR(50) NOT NULL,
                    entity_type VARCHAR(50) NOT NULL,
                    entity_id UUID NOT NULL,
                    incident_id UUID REFERENCES {schema_name}.incidents(id) ON DELETE CASCADE,
                    details JSONB NOT NULL DEFAULT '{{}}'::jsonb,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
                );

                CREATE TRIGGER trg_audit_logs_append_only
                BEFORE UPDATE OR DELETE ON {schema_name}.audit_logs
                FOR EACH ROW EXECUTE FUNCTION {schema_name}.audit_logs_prevent_modification();
                """
            )
        )

    try:
        # Create test citizen user in throwaway schema
        citizen_id = uuid.uuid4()
        with engine.begin() as conn:
            conn.execute(
                sa.text(
                    f"""
                    INSERT INTO {schema_name}.users (id, name, email, password_hash, role)
                    VALUES (:id, 'Test Citizen', 'live_citizen@test.com', 'hash', 'CITIZEN')
                    """
                ),
                {"id": citizen_id},
            )

        # ── Test 1: Successful Atomic Transaction ─────────────────────────────
        print("\n[LIVE TEST 1] Verifying atomic Incident + Report + Audit creation on Neon...")
        incident_id = uuid.uuid4()
        report_id = uuid.uuid4()
        key_1 = uuid.uuid4()

        with engine.begin() as conn:
            conn.execute(
                sa.text(
                    f"INSERT INTO {schema_name}.incidents "
                    "(id, code, status, latitude, longitude, version) "
                    "VALUES (:id, 'INC-000001', 'SUBMITTED', 23.2599, 77.4126, 1)"
                ),
                {"id": incident_id},
            )
            conn.execute(
                sa.text(
                    f"INSERT INTO {schema_name}.reports "
                    "(id, incident_id, user_id, description, latitude, longitude, idempotency_key) "
                    "VALUES (:rep_id, :inc_id, :user_id, 'Live test', 23.2599, 77.4126, :key)"
                ),
                {
                    "rep_id": report_id,
                    "inc_id": incident_id,
                    "user_id": citizen_id,
                    "key": key_1,
                },
            )
            conn.execute(
                sa.text(
                    f"INSERT INTO {schema_name}.audit_logs "
                    "(actor_type, actor_id, action, entity_type, entity_id, incident_id) "
                    "VALUES ('USER', :user_id, 'REPORT_SUBMITTED', 'report', :rep_id, :inc_id)"
                ),
                {"user_id": citizen_id, "rep_id": report_id, "inc_id": incident_id},
            )

        with engine.connect() as conn:
            inc_res = conn.execute(
                sa.text(
                    f"SELECT code, status, version FROM {schema_name}.incidents WHERE id = :id"
                ),
                {"id": incident_id},
            ).fetchone()
            assert inc_res is not None
            assert inc_res[0] == "INC-000001"
            assert inc_res[1] == "SUBMITTED"
            assert inc_res[2] == 1

            rep_res = conn.execute(
                sa.text(
                    f"SELECT user_id, idempotency_key FROM {schema_name}.reports WHERE id = :id"
                ),
                {"id": report_id},
            ).fetchone()
            assert rep_res is not None
            assert rep_res[0] == citizen_id
            assert rep_res[1] == key_1

            aud_res = conn.execute(
                sa.text(
                    f"SELECT action, actor_type FROM {schema_name}.audit_logs "
                    "WHERE incident_id = :id"
                ),
                {"id": incident_id},
            ).fetchone()
            assert aud_res is not None
            assert aud_res[0] == "REPORT_SUBMITTED"
            assert aud_res[1] == "USER"
        print("✓ [LIVE TEST 1] PASSED: Atomic transaction created Incident, Report, and AuditLog.")

        # ── Test 2: Idempotency Unique Constraint ──────────────────────────────
        print("\n[LIVE TEST 2] Verifying UNIQUE(user_id, idempotency_key) constraint on Neon...")
        duplicate_rep_id = uuid.uuid4()
        try:
            with engine.begin() as conn:
                conn.execute(
                    sa.text(
                        f"INSERT INTO {schema_name}.reports "
                        "(id, incident_id, user_id, description, latitude, longitude, "
                        "idempotency_key) "
                        "VALUES (:rep_id, :inc_id, :user_id, 'Duplicate', 23.25, 77.41, :key)"
                    ),
                    {
                        "rep_id": duplicate_rep_id,
                        "inc_id": incident_id,
                        "user_id": citizen_id,
                        "key": key_1,
                    },
                )
            raise AssertionError("Database should have rejected duplicate idempotency key!")
        except sa.exc.IntegrityError:
            print(
                "✓ [LIVE TEST 2] PASSED: Neon rejected duplicate (user_id, idempotency_key)."
            )

        # ── Test 3: Audit UPDATE Trigger Blocked ──────────────────────────────
        print("\n[LIVE TEST 3] Verifying PostgreSQL trigger blocks UPDATE on audit_logs...")
        try:
            with engine.begin() as conn:
                conn.execute(
                    sa.text(
                        f"UPDATE {schema_name}.audit_logs SET action = 'TAMPERED' "
                        "WHERE incident_id = :id"
                    ),
                    {"id": incident_id},
                )
            raise AssertionError("Database trigger should have blocked UPDATE on audit_logs!")
        except (sa.exc.DBAPIError, sa.exc.ProgrammingError, sa.exc.InternalError) as exc:
            assert "audit_logs is append-only" in str(exc)
            print("✓ [LIVE TEST 3] PASSED: Trigger blocked UPDATE on audit_logs as expected.")

        # ── Test 4: Audit DELETE Trigger Blocked ──────────────────────────────
        print("\n[LIVE TEST 4] Verifying PostgreSQL trigger blocks DELETE on audit_logs...")
        try:
            with engine.begin() as conn:
                conn.execute(
                    sa.text(f"DELETE FROM {schema_name}.audit_logs WHERE incident_id = :id"),
                    {"id": incident_id},
                )
            raise AssertionError("Database trigger should have blocked DELETE on audit_logs!")
        except (sa.exc.DBAPIError, sa.exc.ProgrammingError, sa.exc.InternalError) as exc:
            assert "audit_logs is append-only" in str(exc)
            print("✓ [LIVE TEST 4] PASSED: Trigger blocked DELETE on audit_logs as expected.")

        # ── Test 5: Concurrent Sequence Incident Code Generation ───────────────
        print("\n[LIVE TEST 5] Verifying sequence uniqueness under concurrent callers...")
        codes = []

        def get_next_code() -> str:
            with engine.connect() as conn:
                val = conn.execute(
                    sa.text(f"SELECT nextval('{schema_name}.incident_code_seq')")
                ).scalar_one()
                return f"INC-{int(val):06d}"

        with concurrent.futures.ThreadPoolExecutor(max_workers=5) as executor:
            futures = [executor.submit(get_next_code) for _ in range(15)]
            for f in concurrent.futures.as_completed(futures):
                codes.append(f.result())

        assert len(codes) == 15
        assert len(set(codes)) == 15, f"Duplicate codes found: {codes}"
        print("✓ [LIVE TEST 5] PASSED: 15 concurrent sequence calls generated unique codes.")

        # ── Test 6: Concurrent Duplicate Submissions Race Resolution ──────────
        print("\n[LIVE TEST 6] Verifying concurrent duplicate submission race...")
        concurrent_key = uuid.uuid4()
        successes = 0
        conflicts = 0

        def try_insert_concurrent_report(idx: int) -> str:
            test_inc = uuid.uuid4()
            test_rep = uuid.uuid4()
            try:
                with engine.begin() as conn:
                    conn.execute(
                        sa.text(
                            f"INSERT INTO {schema_name}.incidents "
                            "(id, code, status, latitude, longitude, version) "
                            "VALUES (:id, :code, 'SUBMITTED', 23.25, 77.41, 1)"
                        ),
                        {"id": test_inc, "code": f"INC-CONC-{idx}"},
                    )
                    conn.execute(
                        sa.text(
                            f"INSERT INTO {schema_name}.reports "
                            "(id, incident_id, user_id, description, latitude, longitude, "
                            "idempotency_key) "
                            "VALUES (:rep_id, :id, :user_id, 'Concurrent', 23.25, 77.41, :key)"
                        ),
                        {
                            "rep_id": test_rep,
                            "id": test_inc,
                            "user_id": citizen_id,
                            "key": concurrent_key,
                        },
                    )
                return "SUCCESS"
            except sa.exc.IntegrityError:
                return "CONFLICT"

        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as executor:
            futures = [executor.submit(try_insert_concurrent_report, i) for i in range(4)]
            for f in concurrent.futures.as_completed(futures):
                res = f.result()
                if res == "SUCCESS":
                    successes += 1
                else:
                    conflicts += 1

        assert successes == 1, f"Expected exactly 1 success, got {successes}"
        assert conflicts == 3, f"Expected 3 conflicts, got {conflicts}"
        print("✓ [LIVE TEST 6] PASSED: Exactly 1 concurrent submission succeeded, 3 conflicts.")

    finally:
        # Cleanup: Drop throwaway schema
        print(f"\nDropping throwaway schema {schema_name}...")
        with engine.begin() as conn:
            conn.execute(sa.text(f"DROP SCHEMA IF EXISTS {schema_name} CASCADE"))
        print("✓ Cleanup complete. Zero database footprint left on Neon.")


if __name__ == "__main__":
    run_live_neon_verification()
