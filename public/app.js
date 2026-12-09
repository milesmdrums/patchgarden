import * as THREE from "three";
import { Line2 } from "three/addons/lines/Line2.js";
import { LineGeometry } from "three/addons/lines/LineGeometry.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";

const garden = document.querySelector("#garden");
const detailsPanel = document.querySelector("#project-details");
const detailAuthor = document.querySelector("#detail-author");
const detailTitle = document.querySelector("#detail-title");
const detailDescription = document.querySelector("#detail-description");
const detailLink = document.querySelector("#detail-link");
const linkPlaceholder = document.querySelector("#link-placeholder");
const projectForm = document.querySelector("#project-form");
const formMessage = document.querySelector("#form-message");
const detailParent = document.querySelector("#detail-parent");

let projects = [];
let availableTags = [];

try {
    const response = await fetch("/api/projects");

    if (!response.ok) {
        throw new Error("The server could not load the projects.");
    }

    projects = await response.json();
} catch (error) {
    garden.textContent = "Could not load projects. Please refresh the page.";
    console.error(error);
}

try {
    const response = await fetch("/api/tags");

    if (!response.ok) {
        throw new Error("The server could not load the tags.");
    }

    const result = await response.json();
    availableTags = Array.isArray(result) ? result : [];
} catch (error) {
    console.error("Could not load tags:", error);
}

// Add the view switcher and list interface from JavaScript so it can be added
// without changing the existing page markup or Three.js scene.
const viewStyles = document.createElement("style");
viewStyles.textContent = `
    .garden-view-controls { position:fixed; left:max(16px, 7vw); z-index:10000; display:flex; align-items:center; gap:8px; margin:0; padding:7px; border:1px solid #333; border-radius:8px; background:#000; box-shadow:0 4px 18px rgba(0,0,0,.6); }
    .garden-view-button { padding:9px 14px; border:1px solid #555; border-radius:6px; background:#111; color:#eee; font:inherit; cursor:pointer; }
    .garden-view-button[aria-pressed="true"] { background:#eee; color:#111; }
    #garden[hidden] { display:none !important; }
    #project-list-view { display:none; }
    #project-list-view.is-visible { position:fixed; top:var(--list-view-top, 160px); right:auto; bottom:0; left:0; width:50vw; z-index:2147483646; display:block; overflow-y:auto; overscroll-behavior:contain; touch-action:pan-y; pointer-events:auto; isolation:isolate; padding:16px max(16px, 2vw) 32px; border-right:1px solid #333; background:#000; }
    body.patchgarden-list-open #garden { position:fixed !important; top:0 !important; right:0 !important; bottom:0 !important; left:50vw !important; width:50vw !important; height:100vh !important; min-height:0 !important; margin:0 !important; border:0 !important; border-radius:0 !important; display:block !important; z-index:1 !important; }
    body.patchgarden-list-open #garden canvas { width:100% !important; height:100% !important; }
    .project-list-filters { display:grid; grid-template-columns:minmax(220px, 1fr) minmax(220px, 1fr); gap:16px; margin:0 0 20px; }
    .project-list-filters label { display:grid; gap:7px; }
    .project-list-filters input { width:100%; padding:11px; border:1px solid #555; border-radius:6px; background:#111; color:#fff; font:inherit; }
    .project-tag-filters { display:flex; flex-wrap:wrap; gap:8px; }
    .project-tag-filter { appearance:none; display:inline-flex; align-items:center; padding:6px 11px; border:1px solid #555; border-radius:999px; background:#111; color:#ddd; font:inherit; font-size:.78rem; line-height:1.2; cursor:pointer; transition:background-color .15s ease, color .15s ease, border-color .15s ease; }
    .project-tag-filter:hover { border-color:#a9cd8f; }
    .project-tag-filter[aria-pressed="true"] { border-color:#a9cd8f; background:#a9cd8f; color:#101915; }
    .project-list-count { color:#aaa; }
    .project-list-items { display:grid; gap:12px; }
    .project-list-card { display:grid; grid-template-columns:160px minmax(0, 1fr); gap:16px; align-items:center; padding:12px; border:1px solid #333; border-radius:8px; background:#080808; color:#fff; cursor:pointer; }
    .project-list-card-no-image { grid-template-columns:minmax(0, 1fr); }
    .project-list-card:hover, .project-list-card:focus-visible { border-color:#aaa; }
    .project-list-card img { display:block; width:160px; height:100px; object-fit:contain; background:#000; }
    .project-list-card h2 { margin:0 0 4px; font-size:1.15rem; }
    .project-list-author, .project-list-description { margin:4px 0; color:#bbb; }
    .project-list-tags { display:flex; flex-wrap:wrap; gap:6px; margin-top:8px; }
    .project-list-tag { padding:3px 8px; border-radius:999px; background:#202020; color:#ddd; font-size:.85rem; }
    .project-list-empty { padding:20px 0; color:#aaa; }
    @media (max-width:600px) {
        .project-list-filters { grid-template-columns:1fr; }
        .project-list-card { grid-template-columns:100px minmax(0,1fr); gap:10px; }
        .project-list-card img { width:100px; height:76px; }
    }
`;
document.head.append(viewStyles);

const viewControls = document.createElement("nav");
viewControls.className = "garden-view-controls";
viewControls.setAttribute("aria-label", "Project view");
viewControls.innerHTML = `
    <button class="garden-view-button" type="button" data-action="toggle-list" aria-expanded="false">Open list</button>
`;

const listView = document.createElement("section");
listView.id = "project-list-view";
listView.setAttribute("aria-label", "Project list");
listView.innerHTML = `
    <div class="project-list-filters">
        <label>Search by title or author
            <input id="project-list-search" type="search" placeholder="Search projects" autocomplete="off">
        </label>
        <fieldset style="margin:0;padding:0;border:0">
            <legend style="margin-bottom:7px">Filter by tags</legend>
            <div id="project-list-tag-filters" class="project-tag-filters"></div>
        </fieldset>
    </div>
    <p id="project-list-count" class="project-list-count" aria-live="polite"></p>
    <div id="project-list-items" class="project-list-items"></div>
`;

document.body.insertBefore(viewControls, garden.parentElement);
const siteHeader = document.querySelector(".site-header");
function positionViewControls() {
    const headerBottom = siteHeader?.getBoundingClientRect().bottom ?? 0;
    viewControls.style.top = `${Math.max(12, headerBottom + 12)}px`;
    listView.style.setProperty(
        "--list-view-top",
        `${Math.max(12, headerBottom + viewControls.offsetHeight + 24)}px`
    );
}
positionViewControls();
window.addEventListener("resize", positionViewControls);
document.body.append(listView);

const listSearch = listView.querySelector("#project-list-search");
const tagFilters = listView.querySelector("#project-list-tag-filters");
const listItems = listView.querySelector("#project-list-items");
const listCount = listView.querySelector("#project-list-count");

function getProjectTags(project) {
    const tags = Array.isArray(project.tags)
        ? project.tags
        : Array.isArray(project.tag_names)
            ? project.tag_names
            : [];

    return tags.map((tag) =>
        typeof tag === "string" ? tag : tag?.name
    ).filter(Boolean);
}

function renderTagFilters() {
    const projectTags = projects.flatMap(getProjectTags);
    const names = [...new Set([...availableTags, ...projectTags])]
        .map((tag) => typeof tag === "string" ? tag : tag?.name)
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b));

    tagFilters.replaceChildren();
    names.forEach((tag) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "project-tag-filter";
        button.dataset.tag = tag;
        button.textContent = tag;
        button.setAttribute("aria-pressed", "false");
        button.addEventListener("click", () => {
            const isSelected = button.getAttribute("aria-pressed") === "true";
            button.setAttribute("aria-pressed", String(!isSelected));
            renderProjectList();
        });
        tagFilters.append(button);
    });

    if (!names.length) {
        const note = document.createElement("span");
        note.className = "project-list-empty";
        note.textContent = "No tags yet";
        tagFilters.append(note);
    }
}

function renderProjectList() {
    const query = listSearch.value.trim().toLocaleLowerCase();
    const selected = [...tagFilters.querySelectorAll('.project-tag-filter[aria-pressed="true"]')]
        .map((button) => button.dataset.tag.toLocaleLowerCase());

    const matches = projects.filter((project) => {
        const textMatches = `${project.title} ${project.author}`
            .toLocaleLowerCase().includes(query);
        const tags = getProjectTags(project).map((tag) => tag.toLocaleLowerCase());
        const tagsMatch = selected.every((tag) => tags.includes(tag));
        return textMatches && tagsMatch;
    });

    listItems.replaceChildren();
    listCount.textContent = `${matches.length} ${matches.length === 1 ? "project" : "projects"}`;

    if (!matches.length) {
        const empty = document.createElement("p");
        empty.className = "project-list-empty";
        empty.textContent = "No projects match those search and tag filters.";
        listItems.append(empty);
        return;
    }

    matches.forEach((project) => {
        const card = document.createElement("article");
        card.className = "project-list-card";
        card.tabIndex = 0;
        card.setAttribute("role", "button");
        card.setAttribute("aria-label", `View ${project.title} by ${project.author}`);

        if (project.thumbnail_url) {
            const image = document.createElement("img");
            image.src = project.thumbnail_url;
            image.alt = "";
            image.loading = "lazy";
            image.addEventListener("error", () => {
                image.remove();
                card.classList.add("project-list-card-no-image");
            }, { once: true });
            card.append(image);
        } else {
            card.classList.add("project-list-card-no-image");
        }

        const info = document.createElement("div");
        const title = document.createElement("h2");
        title.textContent = project.title;
        const author = document.createElement("p");
        author.className = "project-list-author";
        author.textContent = `by ${project.author}`;
        info.append(title, author);

        if (project.description) {
            const description = document.createElement("p");
            description.className = "project-list-description";
            description.textContent = project.description;
            info.append(description);
        }

        const tags = getProjectTags(project);
        if (tags.length) {
            const tagRow = document.createElement("div");
            tagRow.className = "project-list-tags";
            tags.forEach((tag) => {
                const tagElement = document.createElement("span");
                tagElement.className = "project-list-tag";
                tagElement.textContent = tag;
                tagRow.append(tagElement);
            });
            info.append(tagRow);
        }

        card.append(info);
        const openDetails = () => {
            showProject(project);
            focusProjectNode(project);
        };
        card.addEventListener("click", openDetails);
        card.addEventListener("keydown", (event) => {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                openDetails();
            }
        });
        listItems.append(card);
    });
}

renderTagFilters();
renderProjectList();
listSearch.addEventListener("input", renderProjectList);

viewControls.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action='toggle-list']");
    if (!button) return;

    const showList = !document.body.classList.contains("patchgarden-list-open");
    document.body.classList.toggle("patchgarden-list-open", showList);
    listView.classList.toggle("is-visible", showList);
    button.setAttribute("aria-expanded", String(showList));
    button.textContent = showList ? "Close list" : "Open list";
    const hint = document.querySelector(".hint");
    if (hint) hint.hidden = showList;
    if (showList) renderProjectList();
    requestAnimationFrame(resizeGarden);
});

// Assign each project a position and a placeholder color.
const colors = ["#8d527e", "#47745c", "#3e7180", "#a66c48"];

const radius = Math.min(3.6, 1.6 + Math.sqrt(projects.length) * 0.65);

projects.forEach((project, index) => {
    const angle = (index / projects.length) * Math.PI * 2;

    project.position = [
        Math.cos(angle) * radius * 1.15,
        Math.sin(angle) * radius * 0.62,
        Math.sin(angle) * 0.25,
    ];

    project.color = colors[index % colors.length];
});

const parentSearch = document.querySelector("#parent-project-search");
const parentProjectIdInput = document.querySelector("#parent-project-id");
const parentAutocomplete = document.querySelector("#project-autocomplete");
const parentSuggestions = document.querySelector("#parent-project-suggestions");
const tagSearch = document.querySelector("#tag-search");
const tagAutocomplete = document.querySelector("#tag-autocomplete");
const tagSuggestions = document.querySelector("#tag-suggestions");
const selectedTagsContainer = document.querySelector("#selected-tags");

const selectedTags = [];

function getProjectMatchScore(project, searchText) {
    if (!searchText) return 0;

    const title = project.title.toLowerCase();
    const author = project.author.toLowerCase();

    if (title === searchText) return 0;
    if (title.startsWith(searchText)) return 1;
    if (title.includes(searchText)) return 2;
    if (author.startsWith(searchText)) return 3;
    if (author.includes(searchText)) return 4;

    return null;
}

function showProjectSuggestions() {
    const searchText = parentSearch.value.trim().toLowerCase();

    const matches = projects
        .map((project) => ({
            project,
            score: getProjectMatchScore(project, searchText),
        }))
        .filter((match) => match.score !== null)
        .sort((a, b) => a.score - b.score)
        .slice(0, 8);

    parentSuggestions.replaceChildren();

    if (matches.length === 0) {
        const message = document.createElement("div");
        message.className = "project-suggestions-empty";
        message.textContent = "No matching projects";
        parentSuggestions.append(message);
    } else {
        matches.forEach(({ project }) => {
            const option = document.createElement("button");
            option.type = "button";
            option.className = "project-suggestion";
            option.setAttribute("role", "option");
            option.textContent = `${project.title} — ${project.author}`;

            option.addEventListener("click", () => {
                parentSearch.value = `${project.title} — ${project.author}`;
                parentProjectIdInput.value = String(project.id);
                parentSuggestions.hidden = true;
                parentSearch.setAttribute("aria-expanded", "false");
            });

            parentSuggestions.append(option);
        });
    }

    parentSuggestions.hidden = false;
    parentSearch.setAttribute("aria-expanded", "true");
}

parentSearch.addEventListener("focus", showProjectSuggestions);

parentSearch.addEventListener("input", () => {
    // Typing again clears any previous selection until the user chooses a suggestion.
    parentProjectIdInput.value = "";
    showProjectSuggestions();
});

parentSearch.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
        parentSuggestions.hidden = true;
        parentSearch.setAttribute("aria-expanded", "false");
    }
});

function renderSelectedTags() {
    selectedTagsContainer.replaceChildren();

    selectedTags.forEach((tag) => {
        const chip = document.createElement("span");
        chip.className = "selected-tag";

        const name = document.createElement("span");
        name.textContent = tag;

        const removeButton = document.createElement("button");
        removeButton.type = "button";
        removeButton.className = "remove-tag";
        removeButton.textContent = "×";
        removeButton.setAttribute("aria-label", `Remove ${tag}`);

        removeButton.addEventListener("click", () => {
            const index = selectedTags.indexOf(tag);
            if (index !== -1) selectedTags.splice(index, 1);
            renderSelectedTags();
        });

        chip.append(name, removeButton);
        selectedTagsContainer.append(chip);
    });
}

function addTag(value) {
    const tag = value.trim().toLowerCase();

    if (!tag) return;

    if (tag.length > 30) {
        formMessage.textContent = "Tags must be 30 characters or fewer.";
        return;
    }

    if (selectedTags.includes(tag)) {
        tagSearch.value = "";
        showTagSuggestions();
        return;
    }

    if (selectedTags.length >= 10) {
        formMessage.textContent = "You can add up to 10 tags.";
        return;
    }

    selectedTags.push(tag);
    renderSelectedTags();

    tagSearch.value = "";
    tagSuggestions.hidden = true;
    tagSearch.setAttribute("aria-expanded", "false");
    formMessage.textContent = "";
}

function showTagSuggestions() {
    const query = tagSearch.value.trim().toLowerCase();

    const matches = availableTags
        .filter(
            (tag) =>
                tag.toLowerCase().includes(query) &&
                !selectedTags.includes(tag.toLowerCase())
        )
        .sort((a, b) => {
            const aStartsWithQuery = a.toLowerCase().startsWith(query);
            const bStartsWithQuery = b.toLowerCase().startsWith(query);
            return Number(bStartsWithQuery) - Number(aStartsWithQuery);
        })
        .slice(0, 8);

    tagSuggestions.replaceChildren();

    matches.forEach((tag) => {
        const option = document.createElement("button");
        option.type = "button";
        option.className = "project-suggestion";
        option.setAttribute("role", "option");
        option.textContent = tag;
        option.addEventListener("click", () => addTag(tag));
        tagSuggestions.append(option);
    });

    const exactMatch = availableTags.some(
        (tag) => tag.toLowerCase() === query
    );
    const alreadySelected = selectedTags.includes(query);

    if (query && !exactMatch && !alreadySelected) {
        const createOption = document.createElement("button");
        createOption.type = "button";
        createOption.className = "project-suggestion";
        createOption.setAttribute("role", "option");
        createOption.textContent = `Create "${query}"`;
        createOption.addEventListener("click", () => addTag(query));
        tagSuggestions.append(createOption);
    }

    if (tagSuggestions.childElementCount === 0) {
        const message = document.createElement("div");
        message.className = "project-suggestions-empty";
        message.textContent = "No matching tags";
        tagSuggestions.append(message);
    }

    tagSuggestions.hidden = false;
    tagSearch.setAttribute("aria-expanded", "true");
}

tagSearch.addEventListener("focus", showTagSuggestions);
tagSearch.addEventListener("input", showTagSuggestions);

tagSearch.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
        tagSuggestions.hidden = true;
        tagSearch.setAttribute("aria-expanded", "false");
    }

    if (event.key === "Enter") {
        event.preventDefault();

        const value = tagSearch.value.trim();
        if (!value) return;

        const existingTag = availableTags.find(
            (tag) => tag.toLowerCase() === value.toLowerCase()
        );

        addTag(existingTag || value);
    }
});

document.addEventListener("click", (event) => {
    if (!parentAutocomplete.contains(event.target)) {
        parentSuggestions.hidden = true;
        parentSearch.setAttribute("aria-expanded", "false");
    }

    if (!tagAutocomplete.contains(event.target)) {
        tagSuggestions.hidden = true;
        tagSearch.setAttribute("aria-expanded", "false");
    }
});

const scene = new THREE.Scene();
const cameraTarget = new THREE.Vector3(0, 0, 0);

const camera = new THREE.PerspectiveCamera(
    45,
    garden.clientWidth / garden.clientHeight,
    0.1,
    100
);
camera.position.z = 9;
camera.lookAt(cameraTarget);
const cameraTargetGoal = cameraTarget.clone();
const cameraPositionGoal = camera.position.clone();

const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
});

renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(garden.clientWidth, garden.clientHeight);
garden.appendChild(renderer.domElement);

function makePlaceholderThumbnail(project) {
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

const textureLoader = new THREE.TextureLoader();

// Count how many projects list each project as their parent.
const childCounts = new Map();

projects.forEach((project) => {
    if (project.parent_project_id == null) return;

    const parentId = String(project.parent_project_id);
    childCounts.set(parentId, (childCounts.get(parentId) || 0) + 1);
});


const nodes = projects.map((project, index) => {
    const material = new THREE.MeshBasicMaterial({
        map: makePlaceholderThumbnail(project),
        side: THREE.DoubleSide,
    });

    // Smaller thumbnails grow according to their number of child projects.
    const childCount = childCounts.get(String(project.id)) || 0;
    const nodeSize = 0.8 + Math.min(childCount * 0.12, 0.6);

    const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(1.6, 1),
        material
    );
    mesh.scale.setScalar(nodeSize);

    mesh.position.set(...project.position);
    mesh.userData.project = project;
    mesh.renderOrder = 1;
    scene.add(mesh);

    // Replace the generated placeholder with the submitted image, if present.
    if (project.thumbnail_url) {
        textureLoader.load(
            project.thumbnail_url,
            (imageTexture) => {
                const canvas = document.createElement("canvas");
                canvas.width = 512;
                canvas.height = 320;

                const ctx = canvas.getContext("2d");

                // Draw the image above the caption area.
                const image = imageTexture.image;
                const imageWidth = image.naturalWidth || image.width;
                const imageHeight = image.naturalHeight || image.height;

                const boxWidth = 512;
                const boxHeight = 230;
                const scale = Math.min(boxWidth / imageWidth, boxHeight / imageHeight);

                const drawWidth = imageWidth * scale;
                const drawHeight = imageHeight * scale;
                const drawX = (boxWidth - drawWidth) / 2;
                const drawY = (boxHeight - drawHeight) / 2;

                // Black fills any space around the image.
                ctx.fillStyle = "#000000";
                ctx.fillRect(0, 0, boxWidth, boxHeight);

                ctx.drawImage(image, drawX, drawY, drawWidth, drawHeight);

                // Add a dark strip behind the title and author.
                ctx.fillStyle = "rgba(10, 20, 16, 0.78)";
                ctx.fillRect(0, 230, 512, 90);

                ctx.fillStyle = "#ffffff";
                ctx.font = "bold 30px Arial";
                ctx.fillText(project.title, 24, 270);

                ctx.fillStyle = "#d7dfd4";
                ctx.font = "19px Arial";
                ctx.fillText(`by ${project.author}`, 24, 300);

                const captionTexture = new THREE.CanvasTexture(canvas);
                captionTexture.colorSpace = THREE.SRGBColorSpace;

                material.map = captionTexture;
                material.needsUpdate = true;
                imageTexture.dispose();
            },
            undefined,
            () => {
                console.warn(`Could not load thumbnail for "${project.title}".`);
            }
        );
    }

    return {
        mesh,
        velocity: new THREE.Vector3(),
    };
});

// Connect each project to the next one in the current list.
const connectionPairs = projects
    .filter(
        (project) =>
            project.parent_project_id !== null &&
            project.parent_project_id !== undefined
    )
    .map((project) => {
        const parentIndex = projects.findIndex(
            (candidate) =>
                String(candidate.id) === String(project.parent_project_id)
        );

        const childIndex = projects.findIndex(
            (candidate) => String(candidate.id) === String(project.id)
        );

        return [parentIndex, childIndex];
    })
    .filter(([parentIndex, childIndex]) => parentIndex >= 0 && childIndex >= 0);

const lineDepthOffset = 0.025;

const connections = connectionPairs.map(([start, end]) => {
    const startPosition = nodes[start].mesh.position;
    const endPosition = nodes[end].mesh.position;

    const geometry = new LineGeometry();
    geometry.setPositions([
        startPosition.x,
        startPosition.y,
        startPosition.z - lineDepthOffset,
        endPosition.x,
        endPosition.y,
        endPosition.z - lineDepthOffset,
    ]);

    const material = new LineMaterial({
        color: 0x6e855d,
        linewidth: 2,
        transparent: false,
        depthTest: false,
        depthWrite: false,
    });

    const line = new Line2(geometry, material);
    line.renderOrder = 0;
    scene.add(line);

    return { line, start, end };
});

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const dragPlane = new THREE.Plane();
const dragPoint = new THREE.Vector3();
const dragTargetPosition = new THREE.Vector3();
const panCameraStart = new THREE.Vector3();
const panTargetStart = new THREE.Vector3();

let draggedNode = null;
let isPanning = false;
let pointerMoved = false;
let pointerStartX = 0;
let pointerStartY = 0;
let suppressClickUntil = 0;

function updateRayFromPointer(event) {
    const bounds = renderer.domElement.getBoundingClientRect();

    pointer.x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1;
    pointer.y = -((event.clientY - bounds.top) / bounds.height) * 2 + 1;

    raycaster.setFromCamera(pointer, camera);
}

function getNodeAtPointer(event) {
    updateRayFromPointer(event);

    const hits = raycaster.intersectObjects(nodes.map((node) => node.mesh));
    if (!hits.length) return null;

    return nodes.find((node) => node.mesh === hits[0].object) ?? null;
}

function getProjectAtPointer(event) {
    return getNodeAtPointer(event)?.mesh.userData.project ?? null;
}

function showProject(project) {
    detailAuthor.textContent = `by ${project.author}`;
    detailTitle.textContent = project.title;
    detailDescription.textContent = project.description;

    const parentProject = projects.find(
        (candidate) =>
            String(candidate.id) === String(project.parent_project_id)
    );

    if (parentProject) {
        detailParent.textContent =
            `Connected to "${parentProject.title}" by ${parentProject.author}`;
        detailParent.hidden = false;
    } else {
        detailParent.hidden = true;
    }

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

function focusProjectNode(project) {
    const node = nodes.find(
        (candidate) =>
            String(candidate.mesh.userData.project.id) === String(project.id)
    );
    if (!node) return;

    // Use the same eased camera framing as a click on a node.
    const cameraOffset = cameraPositionGoal.clone().sub(cameraTargetGoal);
    if (cameraOffset.lengthSq() < 0.0001) {
        cameraOffset.set(0, 0, 1);
    }

    cameraOffset.setLength(6.5);
    cameraTargetGoal.copy(node.mesh.position);
    cameraPositionGoal.copy(cameraTargetGoal).add(cameraOffset);
}

renderer.domElement.style.touchAction = "none";
renderer.domElement.style.cursor = "grab";

renderer.domElement.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;

    event.preventDefault();

    pointerStartX = event.clientX;
    pointerStartY = event.clientY;
    pointerMoved = false;

    const node = getNodeAtPointer(event);

    if (node) {
        draggedNode = node;
        dragTargetPosition.copy(node.mesh.position);

        dragPlane.setFromNormalAndCoplanarPoint(
            new THREE.Vector3(0, 0, 1),
            node.mesh.position
        );

        node.velocity.set(0, 0, 0);
    } else {
        isPanning = true;
        panCameraStart.copy(cameraPositionGoal);
        panTargetStart.copy(cameraTargetGoal);
    }

    renderer.domElement.setPointerCapture(event.pointerId);
    renderer.domElement.style.cursor = "grabbing";
});

renderer.domElement.addEventListener("pointermove", (event) => {
    if (draggedNode) {
        updateRayFromPointer(event);

        if (raycaster.ray.intersectPlane(dragPlane, dragPoint)) {
            if (
                Math.hypot(
                    event.clientX - pointerStartX,
                    event.clientY - pointerStartY
                ) > 3
            ) {
                pointerMoved = true;
            }

            dragTargetPosition.copy(dragPoint);
            draggedNode.velocity.set(0, 0, 0);
        }

        return;
    }

    if (isPanning) {
        const deltaX = event.clientX - pointerStartX;
        const deltaY = event.clientY - pointerStartY;

        if (Math.hypot(deltaX, deltaY) > 3) {
            pointerMoved = true;
        }

        const viewHeight =
            2 *
            Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) *
            cameraPositionGoal.distanceTo(cameraTargetGoal);
        const unitsPerPixel = viewHeight / renderer.domElement.clientHeight;

        const panOffset = new THREE.Vector3(
            -deltaX * unitsPerPixel,
            deltaY * unitsPerPixel,
            0
        );

        cameraTargetGoal.copy(panTargetStart).add(panOffset);
        cameraPositionGoal.copy(panCameraStart).add(panOffset);
        return;
    }

    renderer.domElement.style.cursor = getNodeAtPointer(event) ? "grab" : "default";
});

function stopPointerAction(event) {
    if (!draggedNode && !isPanning) return;

    if (pointerMoved) {
        suppressClickUntil = performance.now() + 250;
    }

    if (draggedNode) {
        draggedNode.mesh.position.copy(dragTargetPosition);
        draggedNode.velocity.set(0, 0, 0);
    }

    draggedNode = null;
    isPanning = false;
    renderer.domElement.style.cursor = "grab";

    if (renderer.domElement.hasPointerCapture(event.pointerId)) {
        renderer.domElement.releasePointerCapture(event.pointerId);
    }
}

renderer.domElement.addEventListener("pointerup", stopPointerAction);
renderer.domElement.addEventListener("pointercancel", stopPointerAction);

renderer.domElement.addEventListener("click", (event) => {
    if (performance.now() < suppressClickUntil) return;

    const node = getNodeAtPointer(event);
    if (!node) return;

    const project = node.mesh.userData.project;
    showProject(project);
    focusProjectNode(project);
});

renderer.domElement.addEventListener(
    "wheel",
    (event) => {
        event.preventDefault();

        const cameraOffset = cameraPositionGoal
            .clone()
            .sub(cameraTargetGoal);
        const newDistance = THREE.MathUtils.clamp(
            cameraOffset.length() * Math.exp(event.deltaY * 0.001),
            4,
            60
        );

        cameraOffset.setLength(newDistance);
        cameraPositionGoal.copy(cameraTargetGoal).add(cameraOffset);
    },
    { passive: false }
);

document.querySelector("#close-details").addEventListener("click", () => {
    detailsPanel.hidden = true;
});

function isHttpUrlOrEmpty(value) {
    if (!value) {
        return true;
    }

    try {
        const parsedUrl = new URL(value);
        return parsedUrl.protocol === "http:" || parsedUrl.protocol === "https:";
    } catch {
        return false;
    }
}

// Register the form listener once, outside animate().
let isSubmitting = false;

projectForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (isSubmitting) {
        return;
    }

    const submitButton = projectForm.querySelector('button[type="submit"]');
    const project = Object.fromEntries(new FormData(projectForm).entries());
    project.tags = [...selectedTags];

    if (parentSearch.value.trim() && !parentProjectIdInput.value) {
        formMessage.textContent =
            "Choose a project from the suggestions, or clear the search.";
        return;
    }

    if (
        !isHttpUrlOrEmpty(project.url) ||
        !isHttpUrlOrEmpty(project.thumbnail_url)
    ) {
        formMessage.textContent = "Please use an http or https URL.";
        return;
    }

    isSubmitting = true;
    submitButton.disabled = true;
    formMessage.textContent = "Saving project...";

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
        projectForm.reset();
        parentProjectIdInput.value = "";
        parentSuggestions.replaceChildren();
        parentSuggestions.hidden = true;
        parentSearch.setAttribute("aria-expanded", "false");

        selectedTags.splice(0);
        renderSelectedTags();
        tagSearch.value = "";
        tagSuggestions.replaceChildren();
        tagSuggestions.hidden = true;
        tagSearch.setAttribute("aria-expanded", "false");

        window.location.reload();
    }
    catch (error) {
        formMessage.textContent = error.message;
        isSubmitting = false;
        submitButton.disabled = false;
    }
});

let previousFrameTime = 0;

function animate(time) {
    const deltaTime =
        previousFrameTime === 0
            ? 0
            : Math.min((time - previousFrameTime) / 1000, 0.05);

    previousFrameTime = time;

    // Smooth camera panning and zooming toward their input targets.
    const cameraEase = 1 - Math.exp(-deltaTime * 12);
    camera.position.lerp(cameraPositionGoal, cameraEase);
    cameraTarget.lerp(cameraTargetGoal, cameraEase);
    camera.lookAt(cameraTarget);

    const forces = nodes.map(() => new THREE.Vector3());
    const gravityStrength =
        nodes.length > 1 ? 0.05 / (nodes.length - 1) : 0;

    // Gently attract every pair of nodes and push apart nearby nodes.
    for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
            const towardOther = nodes[j].mesh.position
                .clone()
                .sub(nodes[i].mesh.position);

            const distance = towardOther.length();
            if (distance === 0) continue;

            forces[i].addScaledVector(towardOther, gravityStrength);
            forces[j].addScaledVector(towardOther, -gravityStrength);

            const comfortableDistance = 3.8;
            if (distance < comfortableDistance) {
                const push = towardOther
                    .normalize()
                    .multiplyScalar((comfortableDistance - distance) * 2.0);

                forces[i].sub(push);
                forces[j].add(push);
            }
        }
    }

    // Connected projects act like they are joined by soft springs.
    connectionPairs.forEach(([start, end]) => {
        const towardOther = nodes[end].mesh.position
            .clone()
            .sub(nodes[start].mesh.position);

        const distance = towardOther.length();
        if (distance === 0) return;

        const spring = towardOther.multiplyScalar(
            ((distance - 4) / distance) * 0.7
        );

        forces[start].add(spring);
        forces[end].sub(spring);
    });

    nodes.forEach((node, index) => {
        if (node === draggedNode) {
            const dragEase = 1 - Math.exp(-deltaTime * 22);
            node.mesh.position.lerp(dragTargetPosition, dragEase);
            node.velocity.set(0, 0, 0);
            return;
        }

        // Keep the node cluster centered on the current panned view.
        forces[index].addScaledVector(
            node.mesh.position.clone().sub(cameraTarget),
            -0.04
        );

        node.velocity.addScaledVector(forces[index], deltaTime);
        node.velocity.multiplyScalar(Math.pow(0.92, deltaTime * 60));
        node.mesh.position.addScaledVector(node.velocity, deltaTime);
    });

    connections.forEach(({ line, start, end }) => {
        const startPosition = nodes[start].mesh.position;
        const endPosition = nodes[end].mesh.position;

        line.geometry.setPositions([
            startPosition.x,
            startPosition.y,
            startPosition.z - lineDepthOffset,
            endPosition.x,
            endPosition.y,
            endPosition.z - lineDepthOffset,
        ]);
    });

    renderer.render(scene, camera);
    requestAnimationFrame(animate);
}

function resizeGarden() {
    const width = Math.max(1, garden.clientWidth);
    const height = Math.max(1, garden.clientHeight);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
    connections.forEach(({ line }) => line.material.resolution.set(width, height));
}

window.addEventListener("resize", resizeGarden);

// This call starts the animation loop.
requestAnimationFrame(animate);
