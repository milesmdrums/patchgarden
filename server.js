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

function isHttpUrlOrEmpty(value) {
    if (value === "") {
        return true;
    }

    if (typeof value !== "string") {
        return false;
    }

    try {
        const parsedUrl = new URL(value);
        return parsedUrl.protocol === "http:" || parsedUrl.protocol === "https:";
    } catch {
        return false;
    }
}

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
    await pool.query(`
  ALTER TABLE projects
  ADD COLUMN IF NOT EXISTS parent_project_id INTEGER
  REFERENCES projects(id) ON DELETE SET NULL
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
            `SELECT id, title, author, description, url, thumbnail_url, parent_project_id
       FROM projects
       ORDER BY created_at DESC`
        );

        res.json(result.rows);
    } catch (error) {
        console.error("Could not load projects:", error);
        res.status(500).json({ error: "Could not load projects." });
    }
});

app.post("/api/projects", async (req, res) => {
    const { title, author, description, url, thumbnail_url } = req.body;

    const rawParentId = req.body.parent_project_id;
    console.log("Received parent_project_id:", rawParentId);
    const parentProjectId = rawParentId ? Number(rawParentId) : null;

    if (
        typeof title !== "string" ||
        !title.trim() ||
        typeof author !== "string" ||
        !author.trim() ||
        typeof description !== "string" ||
        !description.trim() ||
        typeof url !== "string" ||
        !url.trim()
    ) {
        return res.status(400).json({
            error: "Title, author, description, and project access or download URL are required.",
        });
    }

    if (
        parentProjectId !== null &&
        (!Number.isInteger(parentProjectId) || parentProjectId <= 0)
    ) {
        return res.status(400).json({ error: "Invalid related project." });
    }

    const projectUrl = typeof url === "string" ? url.trim() : "";
    const thumbnailUrl =
        typeof thumbnail_url === "string" ? thumbnail_url.trim() : "";

    if (
        !isHttpUrlOrEmpty(projectUrl) ||
        !isHttpUrlOrEmpty(thumbnailUrl)
    ) {
        return res.status(400).json({
            error: "Project and thumbnail URLs must use http or https.",
        });
    }

    if (!pool) {
        if (
            parentProjectId !== null &&
            !localProjects.some((project) => project.id === parentProjectId)
        ) {
            return res.status(400).json({ error: "Related project not found." });
        }

        const project = {
            id: Date.now(),
            title: title.trim(),
            author: author.trim(),
            description: description.trim(),
            url: projectUrl,
            thumbnail_url: thumbnailUrl,
            parent_project_id: parentProjectId,
        };

        localProjects.unshift(project);
        return res.status(201).json(project);
    }

    try {
        if (parentProjectId !== null) {
            const parent = await pool.query(
                "SELECT id FROM projects WHERE id = $1",
                [parentProjectId]
            );

            if (parent.rowCount === 0) {
                return res.status(400).json({ error: "Related project not found." });
            }
        }

        const result = await pool.query(
            `INSERT INTO projects
         (title, author, description, url, thumbnail_url, parent_project_id)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, title, author, description, url,
                 thumbnail_url, parent_project_id`,
            [
                title.trim(),
                author.trim(),
                description.trim(),
                projectUrl,
                thumbnailUrl,
                parentProjectId,
            ]
        );

        res.status(201).json(result.rows[0]);
    } catch (error) {
        console.error("Could not save project:", error);
        res.status(500).json({ error: "Could not save project." });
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