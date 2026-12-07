const Database = require('better-sqlite3')
const path = require('path')

const databasePath = path.join(__dirname, '../../ll97.db')

const db = new Database(databasePath, {
  readonly: true,
})

db.pragma('foreign_keys = ON')

module.exports = db