/* ==========================================================================
   🏫 ClassSeatChanger Core Logic & Matter.js Physics Engine
   ========================================================================== */

// --------------------------------------------------------------------------
// 1. Application State
// --------------------------------------------------------------------------
const state = {
    students: [],           // Student objects: { id, name, gender, fixedSeatId }
    rows: 5,                // Classroom grid rows
    cols: 6,                // Classroom grid columns
    fixedSeats: {},         // Map: { seatId: studentId }
    assignment: {},         // Map: { seatId: studentId } (Final layout)
    isFixedMode: false      // Is fixed seat editing mode active?
};

// Matter.js Module Aliases
const { Engine, Render, Runner, Bodies, Composite, Body, Events, Vector } = Matter;
let physicsEngine = null;
let physicsRunner = null;
let physicsRender = null;
let isPhysicsRunning = false;

// --------------------------------------------------------------------------
// 2. DOM Elements & Initializers
// --------------------------------------------------------------------------
document.addEventListener("DOMContentLoaded", () => {
    loadStateFromLocalStorage();
    initializeEventListeners();
    renderClassroomGrid();
    updateSeatStats();
});

function initializeEventListeners() {
    // Student Input Change
    const studentInput = document.getElementById("student-input");
    studentInput.addEventListener("input", handleStudentInput);

    // Number Input Adjustments
    const colsInput = document.getElementById("cols-input");
    const rowsInput = document.getElementById("rows-input");
    colsInput.addEventListener("change", handleGridDimensionChange);
    rowsInput.addEventListener("change", handleGridDimensionChange);

    // Mode Option Toggles
    const modeOptions = document.querySelectorAll(".mode-option");
    modeOptions.forEach(opt => {
        opt.addEventListener("click", () => {
            modeOptions.forEach(o => o.classList.remove("active"));
            opt.classList.add("active");
            opt.querySelector("input").checked = true;
        });
    });

    // Control Buttons
    document.getElementById("toggle-fix-mode").addEventListener("click", toggleFixedSeatMode);
    document.getElementById("start-shuffle").addEventListener("click", startSeatAssignment);
    document.getElementById("btn-reset").addEventListener("click", resetAll);
    document.getElementById("btn-save-image").addEventListener("click", saveAsImage);
    document.getElementById("btn-print").addEventListener("click", () => window.print());
    document.getElementById("btn-remove-fix").addEventListener("click", removeFixedStudent);
}

// --------------------------------------------------------------------------
// 3. Grid & Control Helpers
// --------------------------------------------------------------------------
function adjustInput(id, delta) {
    const input = document.getElementById(id);
    let val = parseInt(input.value) + delta;
    val = Math.max(parseInt(input.min), Math.min(parseInt(input.max), val));
    input.value = val;
    handleGridDimensionChange();
}

function handleGridDimensionChange() {
    state.cols = parseInt(document.getElementById("cols-input").value) || 6;
    state.rows = parseInt(document.getElementById("rows-input").value) || 5;
    
    // Validate current fixed seats against new grid boundaries
    const maxSeatId = state.rows * state.cols;
    Object.keys(state.fixedSeats).forEach(seatId => {
        if (parseInt(seatId) > maxSeatId) {
            delete state.fixedSeats[seatId];
        }
    });

    saveStateToLocalStorage();
    renderClassroomGrid();
    updateSeatStats();
}

// --------------------------------------------------------------------------
// 4. Data Parsing & State Management
// --------------------------------------------------------------------------
function handleStudentInput() {
    const text = document.getElementById("student-input").value;
    // Parse names separated by newlines, commas, or spaces
    const rawNames = text.split(/[\n,]+/).map(n => n.trim()).filter(n => n.length > 0);
    
    state.students = rawNames.map((raw, idx) => {
        let name = raw;
        let gender = "none";
        
        // Extract gender (e.g., 김철수(남), 이영희(여), Jack(M), Emily(F))
        const genderMatch = raw.match(/\((남|여|M|F|m|f)\)$/);
        if (genderMatch) {
            const g = genderMatch[1].toLowerCase();
            name = raw.replace(/\((남|여|M|F|m|f)\)$/, "").trim();
            if (g === "남" || g === "m") gender = "male";
            else if (g === "여" || g === "f") gender = "female";
        }
        
        return {
            id: `student_${idx + 1}`,
            name: name,
            gender: gender,
            fixedSeatId: null
        };
    });

    // Update fixed seat mappings if students are removed
    const validStudentIds = state.students.map(s => s.id);
    Object.keys(state.fixedSeats).forEach(seatId => {
        const studentId = state.fixedSeats[seatId];
        if (!validStudentIds.includes(studentId)) {
            delete state.fixedSeats[seatId];
        }
    });

    document.getElementById("student-count").textContent = `${state.students.length}명 등록됨`;
    saveStateToLocalStorage();
    updateSeatStats();
    renderClassroomGrid();
}

function updateSeatStats() {
    const totalSeats = state.rows * state.cols;
    const studentCount = state.students.length;
    const diff = totalSeats - studentCount;

    document.getElementById("total-seats").textContent = totalSeats;
    
    const diffEl = document.getElementById("seat-diff");
    diffEl.textContent = diff >= 0 ? `${diff}` : `부족 (${Math.abs(diff)})`;
    if (diff < 0) {
        diffEl.className = "text-glow-danger"; // Custom alert
        document.getElementById("start-shuffle").disabled = true;
    } else {
        diffEl.className = "text-glow-cyan";
        document.getElementById("start-shuffle").disabled = studentCount === 0;
    }
}

// --------------------------------------------------------------------------
// 5. LocalStorage & Recovery
// --------------------------------------------------------------------------
function saveStateToLocalStorage() {
    const data = {
        studentText: document.getElementById("student-input").value,
        rows: state.rows,
        cols: state.cols,
        fixedSeats: state.fixedSeats,
        assignment: state.assignment
    };
    localStorage.setItem("class_seat_changer_data", JSON.stringify(data));
}

function loadStateFromLocalStorage() {
    const saved = localStorage.getItem("class_seat_changer_data");
    if (saved) {
        try {
            const data = JSON.parse(saved);
            document.getElementById("student-input").value = data.studentText || "";
            state.rows = data.rows || 5;
            state.cols = data.cols || 6;
            state.fixedSeats = data.fixedSeats || {};
            state.assignment = data.assignment || {};
            
            document.getElementById("rows-input").value = state.rows;
            document.getElementById("cols-input").value = state.cols;
            
            handleStudentInput(); // Parses students list
        } catch (e) {
            console.error("로컬 스토리지 데이터 로드 에러:", e);
        }
    }
}

// --------------------------------------------------------------------------
// 6. UI Grid Rendering
// --------------------------------------------------------------------------
function renderClassroomGrid() {
    const grid = document.getElementById("classroom-grid");
    grid.innerHTML = "";
    
    // Dynamic styling for grid columns
    grid.style.gridTemplateColumns = `repeat(${state.cols}, 1fr)`;

    const totalSeats = state.rows * state.cols;

    for (let i = 1; i <= totalSeats; i++) {
        const seat = document.createElement("div");
        seat.className = "seat glass-panel";
        seat.setAttribute("data-seat-id", i);
        
        // Find if student is assigned to this seat
        const studentId = state.assignment[i] || state.fixedSeats[i];
        const student = state.students.find(s => s.id === studentId);
        
        if (student) {
            seat.classList.add("assigned");
            
            // Name Display
            const nameEl = document.createElement("span");
            nameEl.className = "seat-student-name";
            nameEl.textContent = student.name;
            seat.appendChild(nameEl);
            
            // Gender Badge
            if (student.gender !== "none") {
                const badge = document.createElement("span");
                badge.className = `gender-badge ${student.gender}`;
                badge.textContent = student.gender === "male" ? "남" : "여";
                seat.appendChild(badge);
            }

            // Fixed Pin Indicator
            if (state.fixedSeats[i]) {
                const pin = document.createElement("i");
                pin.className = "fa-solid fa-thumbtack seat-fixed-indicator";
                seat.appendChild(pin);
            }
        }

        seat.addEventListener("click", () => handleSeatClick(i));
        grid.appendChild(seat);
    }

    // Toggle Action Buttons Status
    const hasAssigned = Object.keys(state.assignment).length > 0;
    document.getElementById("btn-save-image").disabled = !hasAssigned;
    document.getElementById("btn-print").disabled = !hasAssigned;
}

// --------------------------------------------------------------------------
// 7. Fixed Seat Setup
// --------------------------------------------------------------------------
let activeSeatIdForModal = null;

function toggleFixedSeatMode() {
    state.isFixedMode = !state.isFixedMode;
    const btn = document.getElementById("toggle-fix-mode");
    const status = document.getElementById("app-status");
    
    if (state.isFixedMode) {
        document.body.classList.add("fixed-config-active");
        btn.innerHTML = `<i class="fa-solid fa-check"></i> 고정석 편집 완료`;
        btn.className = "glass-btn btn-primary w-full";
        status.innerHTML = `<i class="fa-solid fa-circle-exclamation text-glow-cyan"></i> 책상을 클릭하여 특정 학생을 고정할 수 있습니다.`;
    } else {
        document.body.classList.remove("fixed-config-active");
        btn.innerHTML = `<i class="fa-solid fa-crosshairs"></i> 고정석 편집 모드 시작`;
        btn.className = "glass-btn btn-secondary w-full";
        status.innerHTML = `<i class="fa-solid fa-circle-info"></i> 설정이 업데이트 되었습니다. 자리 배치를 진행하세요.`;
    }
}

function handleSeatClick(seatId) {
    if (!state.isFixedMode) return;

    activeSeatIdForModal = seatId;
    const modal = document.getElementById("fixed-student-modal");
    const seatInfo = document.getElementById("modal-seat-info");
    const studentListGrid = document.getElementById("modal-student-list");
    const removeBtn = document.getElementById("btn-remove-fix");

    const rowIdx = Math.ceil(seatId / state.cols);
    const colIdx = seatId % state.cols === 0 ? state.cols : seatId % state.cols;
    seatInfo.innerHTML = `선택된 위치: <strong>${rowIdx}줄 ${colIdx}분단</strong> (자리 번호: ${seatId})`;

    // Check if currently fixed
    const currentlyFixedStudentId = state.fixedSeats[seatId];
    removeBtn.style.display = currentlyFixedStudentId ? "block" : "none";

    // Populate student selector list
    studentListGrid.innerHTML = "";
    state.students.forEach(student => {
        const opt = document.createElement("div");
        opt.className = "student-option";
        opt.textContent = student.name + (student.gender !== "none" ? (student.gender === "male" ? "(남)" : "(여)") : "");
        
        // Find if this student is already pinned in another seat
        const pinnedElsewhereSeat = Object.keys(state.fixedSeats).find(
            sId => state.fixedSeats[sId] === student.id && parseInt(sId) !== seatId
        );

        if (pinnedElsewhereSeat) {
            opt.classList.add("pinned-elsewhere");
            opt.title = `${pinnedElsewhereSeat}번 자리에 이미 고정되어 있습니다.`;
        } else {
            if (currentlyFixedStudentId === student.id) {
                opt.classList.add("selected");
            }
            opt.addEventListener("click", () => selectStudentForFixedSeat(student.id));
        }

        studentListGrid.appendChild(opt);
    });

    modal.classList.add("active");
}

function selectStudentForFixedSeat(studentId) {
    if (!activeSeatIdForModal) return;

    // Assign
    state.fixedSeats[activeSeatIdForModal] = studentId;
    saveStateToLocalStorage();
    closeModal();
    renderClassroomGrid();
}

function removeFixedStudent() {
    if (!activeSeatIdForModal) return;
    delete state.fixedSeats[activeSeatIdForModal];
    saveStateToLocalStorage();
    closeModal();
    renderClassroomGrid();
}

function closeModal() {
    document.getElementById("fixed-student-modal").classList.remove("active");
    activeSeatIdForModal = null;
}

// --------------------------------------------------------------------------
// 8. Seat Assignment Algorithms
// --------------------------------------------------------------------------
function startSeatAssignment() {
    if (state.students.length === 0) return;
    if (isPhysicsRunning) return;

    // Reset previous layout
    state.assignment = {};

    const totalSeats = state.rows * state.cols;
    const fixedSeatMap = { ...state.fixedSeats };

    // Filter out pinned students and seats
    const pinnedStudentIds = Object.values(fixedSeatMap);
    const unpinnedStudents = state.students.filter(s => !pinnedStudentIds.includes(s.id));
    
    // Find unpinned seat positions
    const unpinnedSeats = [];
    for (let i = 1; i <= totalSeats; i++) {
        if (!fixedSeatMap[i]) {
            unpinnedSeats.push(i);
        }
    }

    // Shuffle the unpinned students (Fisher-Yates)
    const shuffledStudents = [...unpinnedStudents];
    for (let i = shuffledStudents.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffledStudents[i], shuffledStudents[j]] = [shuffledStudents[j], shuffledStudents[i]];
    }

    // Build temporary final layout (including fixed positions)
    const finalLayout = { ...fixedSeatMap };
    shuffledStudents.forEach((student, idx) => {
        if (idx < unpinnedSeats.length) {
            const seatId = unpinnedSeats[idx];
            finalLayout[seatId] = student.id;
        }
    });

    // Check Shuffle Mode
    const selectedMode = document.querySelector('input[name="shuffle-mode"]:checked').value;
    
    if (selectedMode === "instant") {
        state.assignment = finalLayout;
        saveStateToLocalStorage();
        renderClassroomGrid();
        
        // Add pop-in micro-animation class to unpinned seats
        unpinnedSeats.forEach(seatId => {
            const el = document.querySelector(`.seat[data-seat-id="${seatId}"]`);
            if (el) el.classList.add("newly-assigned");
        });
        
        document.getElementById("app-status").innerHTML = `<i class="fa-solid fa-circle-check text-glow-cyan"></i> 배치가 신속하게 완료되었습니다!`;
    } else {
        runPhysicsShuffle(finalLayout, unpinnedSeats);
    }
}

// --------------------------------------------------------------------------
// 9. Matter.js Physics Simulation Shuffle
// --------------------------------------------------------------------------
function runPhysicsShuffle(finalLayout, unpinnedSeats) {
    isPhysicsRunning = true;
    
    const container = document.getElementById("classroom-capture-area");
    const grid = document.getElementById("classroom-grid");
    const canvasContainer = document.getElementById("physics-overlay-container");
    const canvas = document.getElementById("physics-canvas");
    
    // 1. Prepare UI Grid: render empty layout first
    state.assignment = { ...state.fixedSeats }; // Show only fixed ones first
    renderClassroomGrid();
    
    // Enable canvas overlay
    canvasContainer.style.display = "block";
    
    const width = container.clientWidth;
    const height = container.clientHeight;
    canvas.width = width;
    canvas.height = height;

    // 2. Initialize Matter.js Engine & World
    physicsEngine = Engine.create({ gravity: { y: 0.8, x: 0 } });
    const world = physicsEngine.world;

    // Calculate actual screen coordinates of each seat inside container
    const seatPositions = {};
    const containerRect = container.getBoundingClientRect();
    
    unpinnedSeats.forEach(seatId => {
        const seatEl = document.querySelector(`.seat[data-seat-id="${seatId}"]`);
        if (seatEl) {
            const rect = seatEl.getBoundingClientRect();
            seatPositions[seatId] = {
                x: rect.left - containerRect.left + rect.width / 2,
                y: rect.top - containerRect.top + rect.height / 2,
                width: rect.width,
                height: rect.height
            };
        }
    });

    // 3. Create Boundaries (ground, walls, peg layout)
    const wallOptions = { isStatic: true, restitution: 0.6, friction: 0.1, render: { visible: false } };
    const ground = Bodies.rectangle(width / 2, height + 30, width * 2, 60, wallOptions);
    const leftWall = Bodies.rectangle(-30, height / 2, 60, height * 2, wallOptions);
    const rightWall = Bodies.rectangle(width + 30, height / 2, 60, height * 2, wallOptions);
    Composite.add(world, [ground, leftWall, rightWall]);

    // Create dynamic pegs (bumpers) in between seats to create bouncing platform pathing
    const pegs = [];
    Object.values(seatPositions).forEach(pos => {
        // Drop a peg slightly above and between seat slots to bounce around
        const peg = Bodies.circle(pos.x, pos.y - pos.height / 1.5, 6, {
            isStatic: true,
            restitution: 0.9,
            render: { fillStyle: "#ffffff", opacity: 0.15 }
        });
        pegs.push(peg);
    });
    Composite.add(world, pegs);

    // 4. Create custom Custom Canvas Renderer
    physicsRender = Render.create({
        canvas: canvas,
        engine: physicsEngine,
        options: {
            width: width,
            height: height,
            wireframes: false,
            background: 'transparent'
        }
    });

    Render.run(physicsRender);
    physicsRunner = Runner.create();
    Runner.run(physicsRunner, physicsEngine);

    // 5. Build Drop Queue
    const dropQueue = [];
    unpinnedSeats.forEach(seatId => {
        const studentId = finalLayout[seatId];
        const student = state.students.find(s => s.id === studentId);
        if (student) {
            dropQueue.push({
                student: student,
                seatId: seatId,
                targetPos: seatPositions[seatId]
            });
        }
    });

    // Shuffle drop order of balls for visual randomness
    dropQueue.sort(() => Math.random() - 0.5);

    const activeBalls = [];
    let dropIndex = 0;

    // Status label
    const statusText = document.getElementById("app-status");
    statusText.innerHTML = `<i class="fa-solid fa-circle-nodes text-glow-cyan"></i> 학생 공이 굴러 떨어지는 중...`;

    // Drop balls one by one
    const dropInterval = setInterval(() => {
        if (dropIndex >= dropQueue.length) {
            clearInterval(dropInterval);
            return;
        }

        const task = dropQueue[dropIndex];
        // Random start X position on top boundary
        const startX = Math.random() * (width - 100) + 50;
        const radius = Math.min(task.targetPos.width / 2.5, 38);

        // Define student circle body
        const ball = Bodies.circle(startX, -50, radius, {
            restitution: 0.55,
            friction: 0.05,
            density: 0.001,
            label: `student_ball_${task.student.id}`,
            plugin: {
                student: task.student,
                seatId: task.seatId,
                targetPos: task.targetPos,
                isSettled: false,
                settleProgress: 0, // 0 to 1 for interpolation transition
                size: radius
            }
        });

        // Add visual properties for renderer custom draw
        ball.render.fillStyle = task.student.gender === "male" 
            ? "radial-gradient(circle, #06b6d4 0%, #0891b2 100%)" 
            : (task.student.gender === "female" ? "radial-gradient(circle, #ec4899 0%, #db2777 100%)" : "radial-gradient(circle, #8b5cf6 0%, #6d28d9 100%)");

        // Random spin
        Body.setAngularVelocity(ball, (Math.random() - 0.5) * 0.25);
        Composite.add(world, ball);
        activeBalls.push(ball);
        dropIndex++;
    }, 280);

    // 6. Custom Render & Settle Attraction loop
    Events.on(physicsEngine, "beforeUpdate", () => {
        activeBalls.forEach(ball => {
            const data = ball.plugin;
            if (!data.isSettled) {
                // If ball falls near bottom, or after 1.8 seconds, start pulling it toward its specific desk
                const lifetime = ball.position.y;
                if (lifetime > height * 0.3 || activeBalls.length === dropQueue.length) {
                    // Attraction force calculation
                    const targetVec = Vector.create(data.targetPos.x, data.targetPos.y);
                    const force = Vector.sub(targetVec, ball.position);
                    const distance = Vector.magnitude(force);
                    
                    if (distance < 15 && ball.velocity.y < 2 && ball.velocity.x < 2) {
                        // Settle ball: Disable gravity, snap, lock.
                        data.isSettled = true;
                        Body.setStatic(ball, true);
                        
                        // Transition animation: fade the canvas ball, pop-in the actual HTML card
                        triggerCardReveal(data.seatId, data.student);
                    } else {
                        // Soft attraction pull
                        const pullStrength = 0.00008 * (distance > 100 ? 1 : 1.5);
                        Body.applyForce(ball, ball.position, Vector.mult(Vector.normalise(force), ball.mass * pullStrength));
                        
                        // Slowly dampen velocity to stop wild bouncing
                        Body.setVelocity(ball, { x: ball.velocity.x * 0.98, y: ball.velocity.y * 0.98 });
                    }
                }
            }
        });
    });

    // 7. Render Override to draw names on balls
    Events.on(physicsRender, "afterRender", () => {
        const ctx = canvas.getContext("2d");
        ctx.font = "bold 13px 'Noto Sans KR', sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        activeBalls.forEach(ball => {
            const data = ball.plugin;
            const pos = ball.position;
            const r = data.size;

            ctx.save();
            ctx.translate(pos.x, pos.y);
            ctx.rotate(ball.angle);

            // Draw clean colored sphere
            const gradient = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r);
            if (data.student.gender === "male") {
                gradient.addColorStop(0, '#22d3ee');
                gradient.addColorStop(1, '#0891b2');
            } else if (data.student.gender === "female") {
                gradient.addColorStop(0, '#f472b6');
                gradient.addColorStop(1, '#db2777');
            } else {
                gradient.addColorStop(0, '#a78bfa');
                gradient.addColorStop(1, '#6d28d9');
            }

            ctx.beginPath();
            ctx.arc(0, 0, r, 0, Math.PI * 2);
            ctx.fillStyle = gradient;
            ctx.shadowColor = data.student.gender === "male" ? 'rgba(6, 182, 212, 0.4)' : (data.student.gender === "female" ? 'rgba(236, 72, 153, 0.4)' : 'rgba(139, 92, 246, 0.4)');
            ctx.shadowBlur = 10;
            ctx.fill();
            ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
            ctx.lineWidth = 1.5;
            ctx.stroke();

            // Draw Student Name
            ctx.rotate(-ball.angle); // Keep name text upright
            ctx.fillStyle = "#ffffff";
            ctx.shadowBlur = 0; // Turn off shadow for crisp text
            ctx.fillText(data.student.name, 0, 0);
            
            ctx.restore();
        });
    });

    // 8. Watcher to end physics simulation when all settled
    const checkCompletion = setInterval(() => {
        const allSettled = activeBalls.length === dropQueue.length && activeBalls.every(b => b.plugin.isSettled);
        if (allSettled) {
            clearInterval(checkCompletion);
            
            // Wait brief moment, cleanup Matter.js
            setTimeout(() => {
                // Ensure state matches final layout completely
                state.assignment = finalLayout;
                saveStateToLocalStorage();
                renderClassroomGrid();
                
                // Tear down physics engine
                Render.stop(physicsRender);
                Runner.stop(physicsRunner);
                Composite.clear(world, false);
                Engine.clear(physicsEngine);
                
                // Hide canvas
                canvasContainer.style.display = "none";
                isPhysicsRunning = false;
                
                statusText.innerHTML = `<i class="fa-solid fa-circle-check text-glow-cyan"></i> 플랫뽑기 연출을 통한 자리가 최종 완성되었습니다!`;
            }, 600);
        }
    }, 200);
}

function triggerCardReveal(seatId, student) {
    const seatEl = document.querySelector(`.seat[data-seat-id="${seatId}"]`);
    if (seatEl && !seatEl.classList.contains("assigned")) {
        seatEl.innerHTML = "";
        seatEl.classList.add("assigned", "newly-assigned");

        // Display name
        const nameEl = document.createElement("span");
        nameEl.className = "seat-student-name";
        nameEl.textContent = student.name;
        seatEl.appendChild(nameEl);

        // Display badge
        if (student.gender !== "none") {
            const badge = document.createElement("span");
            badge.className = `gender-badge ${student.gender}`;
            badge.textContent = student.gender === "male" ? "남" : "여";
            seatEl.appendChild(badge);
        }
    }
}

// --------------------------------------------------------------------------
// 10. Reset & Export Utilities
// --------------------------------------------------------------------------
function resetAll() {
    if (isPhysicsRunning) return;
    
    if (confirm("배치된 자리를 초기화하시겠습니까? (고정석은 유지됩니다)")) {
        state.assignment = {};
        saveStateToLocalStorage();
        renderClassroomGrid();
        document.getElementById("app-status").innerHTML = `<i class="fa-solid fa-circle-info"></i> 자리가 초기화되었습니다. 다시 배치를 시작할 수 있습니다.`;
    }
}

function saveAsImage() {
    if (Object.keys(state.assignment).length === 0) return;
    
    const statusText = document.getElementById("app-status");
    statusText.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> 이미지 생성 중...`;
    
    const target = document.getElementById("classroom-capture-area");
    
    // Temporarily apply white theme background for clean capture
    // But since it's glassmorphism dark theme, we capture the premium look.
    // Matter.js overlay container must be hidden (done automatically if simulation ended).
    
    html2canvas(target, {
        backgroundColor: '#0f172a',
        scale: 2, // High resolution
        useCORS: true
    }).then(canvas => {
        const link = document.createElement("a");
        link.download = `자리배치도_${new Date().toISOString().slice(0, 10)}.png`;
        link.href = canvas.toDataURL("image/png");
        link.click();
        
        statusText.innerHTML = `<i class="fa-solid fa-circle-check text-glow-cyan"></i> 자리 배치도가 이미지 파일로 다운로드되었습니다.`;
    }).catch(err => {
        console.error("Image Capture Error:", err);
        statusText.innerHTML = `<i class="fa-solid fa-circle-xmark text-glow-danger"></i> 이미지 생성 실패. 콘솔을 확인해 주세요.`;
    });
}
