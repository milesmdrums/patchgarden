const express = require("express");
const path = require("path");

const app = express();

app.use(express.static(path.join(__dirname, "public")));

const projects = [
  {
    id: 1,
    title: "Soft Circuit",
    author: "Mira Chen",
    description: "A slow-growing network of light and lines.",
    url: "",
  },
  {
    id: 2,
    title: "Window Garden",
    author: "Jon Bell",
    description: "Small plants move with the sound of the room.",
    url: "",
  },
  {
    id: 3,
    title: "Signal Bloom",
    author: "Ari Flores",
    description: "A flower-like pattern made from shifting signals.",
    url: "",
  },
];

app.get("/api/projects", (req, res) => {
  res.json(projects);
});

app.get("/api/health", (req, res) => {
  res.json({ ok: true });
});

const port = process.env.PORT || 3000;

app.listen(port, "0.0.0.0", () => {
  console.log(`Patchgarden is running on port ${port}`);
});