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
    tags: [],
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

    await pool.query(`
        CREATE TABLE IF NOT EXISTS tags (
            id SERIAL PRIMARY KEY,
            name TEXT NOT NULL UNIQUE
        )
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS project_tags (
            project_id INTEGER NOT NULL
                REFERENCES projects(id) ON DELETE CASCADE,
            tag_id INTEGER NOT NULL
                REFERENCES tags(id) ON DELETE CASCADE,
            PRIMARY KEY (project_id, tag_id)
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
        return res.json(
            localProjects.map((project) => ({
                ...project,
                tags: project.tags || [],
            }))
        );
    }

    try {
        const result = await pool.query(`
            SELECT
                p.id,
                p.title,
                p.author,
                p.description,
                p.url,
                p.thumbnail_url,
                p.parent_project_id,
                COALESCE(
                    ARRAY_AGG(t.name ORDER BY t.name)
                        FILTER (WHERE t.id IS NOT NULL),
                    ARRAY[]::TEXT[]
                ) AS tags
            FROM projects p
            LEFT JOIN project_tags pt ON pt.project_id = p.id
            LEFT JOIN tags t ON t.id = pt.tag_id
            GROUP BY
                p.id,
                p.title,
                p.author,
                p.description,
                p.url,
                p.thumbnail_url,
                p.parent_project_id,
                p.created_at
            ORDER BY p.created_at DESC
        `);

        res.json(result.rows);
    } catch (error) {
        console.error("Could not load projects:", error);
        res.status(500).json({ error: "Could not load projects." });
    }
});

app.get("/api/tags", async (req, res) => {
    if (!pool) {
        const names = [
            ...new Set(
                localProjects.flatMap((project) => project.tags || [])
            ),
        ].sort();

        return res.json(names);
    }

    try {
        const result = await pool.query(
            "SELECT name FROM tags ORDER BY name"
        );

        res.json(result.rows.map((tag) => tag.name));
    } catch (error) {
        console.error("Could not load tags:", error);
        res.status(500).json({ error: "Could not load tags." });
    }
});

app.post("/api/projects", async (req, res) => {
    const body = req.body || {};
    const { title, author, description, url, thumbnail_url } = body;

    const rawParentId = body.parent_project_id;
    const parentProjectId = rawParentId ? Number(rawParentId) : null;

    const submittedTags = body.tags ?? [];

    if (
        !Array.isArray(submittedTags) ||
        submittedTags.length > 10 ||
        submittedTags.some(
            (tag) =>
                typeof tag !== "string" ||
                !tag.trim() ||
                tag.trim().length > 30
        )
    ) {
        return res.status(400).json({
            error: "Use up to 10 tags, with no more than 30 characters each.",
        });
    }

    const tags = [
        ...new Set(submittedTags.map((tag) => tag.trim().toLowerCase())),
    ];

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

    const projectUrl = url.trim();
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
            tags,
        };

        localProjects.unshift(project);
        return res.status(201).json(project);
    }

    let client;

    try {
        client = await pool.connect();
        await client.query("BEGIN");

        if (parentProjectId !== null) {
            const parent = await client.query(
                "SELECT id FROM projects WHERE id = $1",
                [parentProjectId]
            );

            if (parent.rowCount === 0) {
                await client.query("ROLLBACK");
                return res.status(400).json({
                    error: "Related project not found.",
                });
            }
        }

        const result = await client.query(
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

        const savedTags = [];

        for (const name of tags) {
            const tagResult = await client.query(
                `INSERT INTO tags (name)
                 VALUES ($1)
                 ON CONFLICT (name) DO UPDATE
                     SET name = EXCLUDED.name
                 RETURNING id, name`,
                [name]
            );

            const tag = tagResult.rows[0];

            await client.query(
                `INSERT INTO project_tags (project_id, tag_id)
                 VALUES ($1, $2)
                 ON CONFLICT DO NOTHING`,
                [result.rows[0].id, tag.id]
            );

            savedTags.push(tag.name);
        }

        await client.query("COMMIT");

        res.status(201).json({
            ...result.rows[0],
            tags: savedTags,
        });
    } catch (error) {
        if (client) {
            try {
                await client.query("ROLLBACK");
            } catch (rollbackError) {
                console.error("Could not roll back project save:", rollbackError);
            }
        }

        console.error("Could not save project:", error);
        res.status(500).json({ error: "Could not save project." });
    } finally {
        if (client) {
            client.release();
        }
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