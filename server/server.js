const express = require('express')
const cors = require('cors')
require('dotenv').config()

const buildingRoutes = require('./routes/buildingRoutes')

const app = express()

app.use(cors())
app.use(express.json())

app.get('/', (req, res) => {
  res.send('LL97 API is running')
})

app.get('/api/health', (req, res) => {
  res.json({
    message: 'Backend is working',
    database: 'connected',
  })
})

app.use('/api/buildings', buildingRoutes)

const PORT = process.env.PORT || 3000

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`)
})