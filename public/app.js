import * as THREE from "three";

const response = await fetch("/api/projects");

if (!response.ok) {
    throw new Error("The server could not load the projects.");
}

const projects = await response.json();

const positions = [
    [-2.7, 0.8, 0],
    [0, -0.7, -0.5],
    [2.7, 0.8, 0],
];

const colors = ["#8d527e", "#47745c", "#3e7180"];

projects.forEach((project, index) => {
    project.position = positions[index % positions.length];
    project.color = colors[index % colors.length];
});

const garden = document.querySelector("#garden");
const detailsPanel = document.querySelector("#project-details");
const detailAuthor = document.querySelector("#detail-author");
const detailTitle = document.querySelector("#detail-title");
const detailDescription = document.querySelector("#detail-description");
const detailLink = document.querySelector("#detail-link");
const linkPlaceholder = document.querySelector("#link-placeholder");

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(
    45,
    garden.clientWidth / garden.clientHeight,
    0.1,
    100
);
camera.position.z = 9;

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(garden.clientWidth, garden.clientHeight);
garden.appendChild(renderer.domElement);

function makeThumbnail(project) {
    if (project.thumbnail_url) {
        const texture = new THREE.TextureLoader().load(project.thumbnail_url);
        texture.colorSpace = THREE.SRGBColorSpace;
        return texture;
    }
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 320;

    const ctx = canvas.getContext("2d");

    ctx.fillStyle = project.color;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.globalAlpha = 0.35;
    ctx.fillStyle = "#f4e8c1";
    ctx.beginPath();
    ctx.arc(360, 115, 80, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#f4e8c1";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(360, 115, 145, 48, -0.4, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = 1;
    ctx.fillStyle = "rgba(10, 20, 16, 0.72)";
    ctx.fillRect(0, 230, 512, 90);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 30px Arial";
    ctx.fillText(project.title, 24, 270);

    ctx.fillStyle = "#d7dfd4";
    ctx.font = "19px Arial";
    ctx.fillText(`by ${project.author}`, 24, 300);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}

const nodes = projects.map((project, index) => {
    const material = new THREE.MeshBasicMaterial({
        map: makeThumbnail(project),
        side: THREE.DoubleSide,
    });

    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.375), material);
    mesh.position.set(...project.position);
    mesh.userData.project = project;
    scene.add(mesh);

    return {
        mesh,
        basePosition: project.position,
        phase: index * 1.8,
    };
});

const connections = [[0, 1], [1, 2]].map(([start, end]) => {
    const geometry = new THREE.BufferGeometry();
    const material = new THREE.LineBasicMaterial({
        color: 0xa9cd8f,
        transparent: true,
        opacity: 0.65,
    });

    const line = new THREE.Line(geometry, material);
    scene.add(line);
    return { line, start, end };
});

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

function getProjectAtPointer(event) {
    const bounds = renderer.domElement.getBoundingClientRect();

    pointer.x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1;
    pointer.y = -((event.clientY - bounds.top) / bounds.height) * 2 + 1;

    raycaster.setFromCamera(pointer, camera);

    const hits = raycaster.intersectObjects(nodes.map((node) => node.mesh));
    return hits[0]?.object.userData.project ?? null;
}

function showProject(project) {
    detailAuthor.textContent = `by ${project.author}`;
    detailTitle.textContent = project.title;
    detailDescription.textContent = project.description;

    if (project.url) {
        detailLink.href = project.url;
        detailLink.hidden = false;
        linkPlaceholder.hidden = true;
    } else {
        detailLink.hidden = true;
        linkPlaceholder.hidden = false;
    }

    detailsPanel.hidden = false;
}

renderer.domElement.addEventListener("click", (event) => {
    const project = getProjectAtPointer(event);
    if (project) showProject(project);
});

renderer.domElement.addEventListener("pointermove", (event) => {
    garden.style.cursor = getProjectAtPointer(event) ? "pointer" : "grab";
});

document.querySelector("#close-details").addEventListener("click", () => {
    detailsPanel.hidden = true;
});

function animate(time) {
    const seconds = time * 0.001;

    nodes.forEach((node) => {
        const [x, y, z] = node.basePosition;

        node.mesh.position.set(
            x + Math.sin(seconds * 0.5 + node.phase) * 0.18,
            y + Math.cos(seconds * 0.6 + node.phase) * 0.2,
            z + Math.sin(seconds * 0.4 + node.phase) * 0.12
        );
    });

    connections.forEach(({ line, start, end }) => {
        line.geometry.setFromPoints([
            nodes[start].mesh.position,
            nodes[end].mesh.position,
        ]);
    });

    renderer.render(scene, camera);

    const projectForm = document.querySelector("#project-form");
    const formMessage = document.querySelector("#form-message");

    projectForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        formMessage.textContent = "Saving project...";

        const project = Object.fromEntries(
            new FormData(projectForm).entries()
        );

        try {
            const response = await fetch("/api/projects", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify(project),
            });

            const result = await response.json().catch(() => ({}));

            if (!response.ok) {
                throw new Error(result.error || "The server could not save the project.");
            }

            formMessage.textContent = "Project saved. Refreshing the garden...";
            window.location.reload();
        } catch (error) {
            formMessage.textContent = error.message;
        }
    });

    requestAnimationFrame(animate);
}

window.addEventListener("resize", () => {
    camera.aspect = garden.clientWidth / garden.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(garden.clientWidth, garden.clientHeight);
});

requestAnimationFrame(animate);