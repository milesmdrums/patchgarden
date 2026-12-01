const express = require("express");
const path = require("path");
const { Pool } = require("pg");

const app = express();

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

const initialProjects = [
  {
    title: "Soft Circuit",
    author: "Mira Chen",
    description: "A slow-growing network of light and lines.",
    url: "",
  },
  {
    title: "Window Garden",
    author: "Jon Bell",
    description: "Small plants move with the sound of the room.",
    url: "",
  },
  {
    title: "Signal Bloom",
    author: "Ari Flores",
    description: "A flower-like pattern made from shifting signals.",
    url: "",
  },
];

const localProjects = initialProjects.map((project, index) => ({
  id: index + 1,
  ...project,
}));

const pool = process.env.DATABASE_URL
  ? new Pool({ connectionString: process.env.DATABASE_URL })
  : null;

async function initializeDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS projects (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      author TEXT NOT NULL,
      description TEXT NOT NULL,
      url TEXT NOT NULL DEFAULT '',
      thumbnail_url TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  const result = await pool.query(
    "SELECT COUNT(*)::int AS count FROM projects"
  );

  if (result.rows[0].count === 0) {
    for (const project of initialProjects) {
      await pool.query(
        `INSERT INTO projects (title, author, description, url)
         VALUES ($1, $2, $3, $4)`,
        [project.title, project.author, project.description, project.url]
      );
    }
  }
}

app.get("/api/projects", async (req, res) => {
  if (!pool) {
    return res.json(localProjects);
  }

  try {
    const result = await pool.query(
      `SELECT id, title, author, description, url, thumbnail_url
       FROM projects
       ORDER BY created_at DESC`
    );

    res.json(result.rows);
  } catch (error) {
    console.error("Could not load projects:", error);
    res.status(500).json({ error: "Could not load projects." });
  }
});

app.get("/api/health", (req, res) => {
  res.json({ ok: true });
});

const port = process.env.PORT || 3000;

async function startServer() {
  if (pool) {
    await initializeDatabase();
    console.log("Connected to Postgres.");
  }

  app.listen(port, "0.0.0.0", () => {
    console.log(`Patchgarden is running on port ${port}`);
  });
}

startServer().catch((error) => {
  console.error("Could not start Patchgarden:", error);
  process.exit(1);
});