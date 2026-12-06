DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM "User"
        WHERE LOWER("role") NOT IN ('admin', 'staff')
    ) THEN
        RAISE EXCEPTION 'User.role contains values outside admin/staff; resolve them before converting to the Role enum';
    END IF;
END $$;

CREATE TYPE "Role" AS ENUM ('ADMIN', 'STAFF');

ALTER TABLE "User" ALTER COLUMN "role" DROP DEFAULT;

ALTER TABLE "User"
    ALTER COLUMN "role" TYPE "Role"
    USING (
        CASE LOWER("role")
            WHEN 'admin' THEN 'ADMIN'::"Role"
            WHEN 'staff' THEN 'STAFF'::"Role"
        END
    );

ALTER TABLE "User" ALTER COLUMN "role" SET DEFAULT 'STAFF';
