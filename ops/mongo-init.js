// =====================================================
// ops/mongo-init.js
// Runs ONCE, when the MongoDB volume is empty (mongosh).
// Creates the accounts of the platform with the MINIMUM rights:
//   pfe_app    the running application: read and write, but on the audit log only
//              "find" and "insert": nobody can alter or erase the audit trail,
//              not even a hacker who stole the application's password
//   pfe_admin  indexes and restore (used by hand, never by the application)
//   pfe_backup read-only, for the backups
// The passwords come from the environment, never from this file.
// COLLECTIONS must list every collection of the models except "auditlogs"
// (a test fails if a model is added and this list is not updated).
// =====================================================

const DB_NAME = "pfe";
const COLLECTIONS = [
  "applications", "assignments", "defenses", "documents", "notifications", "rooms",
  "sessions", "students", "subjects", "teacherbookings", "teachers", "timeslots", "users",
];
const APP_ACTIONS = ["find", "insert", "update", "remove", "listIndexes"];

const appDb = db.getSiblingDB(DB_NAME);

appDb.createRole({
  role: "pfeAppRole",
  privileges: [
    ...COLLECTIONS.map((collection) => ({ resource: { db: DB_NAME, collection }, actions: APP_ACTIONS })),
    { resource: { db: DB_NAME, collection: "auditlogs" }, actions: ["find", "insert", "listIndexes"] },
  ],
  roles: [],
});

appDb.createUser({ user: "pfe_app", pwd: process.env.MONGO_APP_PASSWORD, roles: ["pfeAppRole"] });
appDb.createUser({ user: "pfe_admin", pwd: process.env.MONGO_MIGRATE_PASSWORD, roles: [{ role: "dbOwner", db: DB_NAME }] });
appDb.createUser({ user: "pfe_backup", pwd: process.env.MONGO_BACKUP_PASSWORD, roles: [{ role: "read", db: DB_NAME }] });

print("[INIT] Accounts pfe_app, pfe_admin and pfe_backup created.");