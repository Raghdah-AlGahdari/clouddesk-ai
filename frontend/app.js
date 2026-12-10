
const API_URL = "http://localhost:8000";
const registerForm = document.getElementById("registerForm");
if (registerForm) {
    registerForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const formData = new FormData(registerForm);
        const data = Object.fromEntries(formData.entries());
        const message = document.getElementById("message");
        const response = await fetch(`${API_URL}/register`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify(data),
        });
        const result = await response.json();
        if (response.ok) {
            message.textContent = result.message || "Account created! You can now log in.";
            message.style.color = "green";
        } else {
            message.textContent = typeof result.detail === "string" ? result.detail : "Please check your details and try again.";
            message.style.color = "red";
        }
    });
}

const loginForm = document.getElementById("loginForm");
if (loginForm) {
    loginForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const formData = new FormData(loginForm);
        const data = Object.fromEntries(formData.entries());
        const message = document.getElementById("message");
        const response = await fetch(`${API_URL}/login`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify(data),
        });
        const result = await response.json();
        if (response.ok) {
            localStorage.setItem("access_token", result.access_token);
            message.textContent = "Login successful!";
            message.style.color = "green";
            // Redirect to the dashboard or another page
            window.location.href = "tickets.html"; // Change this to your desired page
        } else {
            message.textContent = typeof result.detail === "string" ? result.detail : "Please check your details and try again.";
            message.style.color = "red";
        }
    });
}

const ticketForm = document.getElementById("ticketForm");
if (ticketForm) {
    // 1. Not logged in? Go to the login page
    const token = localStorage.getItem("access_token");
    if (!token) {
        window.location.href = "login.html";
    } else {
        // 2. Get my tickets from the API and show them on the page
        async function loadTickets() {
            const response = await fetch(`${API_URL}/tickets`, {
                headers: {
                    "Authorization": `Bearer ${token}`,
                },
            });

            // Token expired or invalid remove it and go back to login
            if (response.status === 401) {
                localStorage.removeItem("access_token");
                window.location.href = "login.html";
                return;
            }
            // Find the <ul> and empty it (so tickets aren't shown twice)
            const tickets = await response.json();
            const ticketList = document.getElementById("ticketList");
            ticketList.innerHTML = "";
            for (const ticket of tickets) {
                // a new row
                const row = document.createElement("tr");
                //cell1:title
                const titleCell = document.createElement("td");
                const titleLink = document.createElement("a");
                titleLink.href = `ticket_details.html?id=${ticket.id}`;
                titleLink.textContent = ticket.title;
                titleCell.appendChild(titleLink);
                row.appendChild(titleCell);
                // cell 2: priority, with a badge
                const priorityCell = document.createElement("td");
                const priorityBadge = document.createElement("span");
                priorityBadge.className = `badge ${ticket.priority.toLowerCase()}`;
                priorityBadge.textContent = ticket.priority;
                priorityCell.appendChild(priorityBadge);
                row.appendChild(priorityCell);

                // cell 3: status, with a badge
                const statusCell = document.createElement("td");
                const statusBadge = document.createElement("span");
                statusBadge.className = `badge ${ticket.status.toLowerCase()}`;
                statusBadge.textContent = ticket.status;
                statusCell.appendChild(statusBadge);
                row.appendChild(statusCell);

                // cell 4: category
                const categoryCell = document.createElement("td");
                categoryCell.textContent = ticket.category ? ticket.category.name : "—";
                row.appendChild(categoryCell);


                // cell 5: assignee
                const assigneeCell = document.createElement("td");
                const assigneeBadge = document.createElement("span");
                assigneeBadge.className = ticket.assigned_to ? "badge assigned" : "badge unassigned";
                assigneeBadge.textContent = ticket.assigned_to ? "Assigned" : "Unassigned";
                assigneeCell.appendChild(assigneeBadge);
                row.appendChild(assigneeCell);

                ticketList.appendChild(row);
            }
        }
        // Show the Admin panel, Dashboard links only for staff
        async function checkRole() {
            const response = await fetch(`${API_URL}/me`, {
                headers: {
                    "Authorization": `Bearer ${token}`,
                },
            });
            const user = await response.json();
            if (user.role === "admin" || user.role === "agent") {
                document.getElementById("adminLink").style.display = "";
                document.getElementById("dashboardLink").style.display = "";
            }
        }
        //fill the category dropdown from the API
        async function loadCategories() {
            // /categories is public, so no token is needed
            const response = await fetch(`${API_URL}/categories`);
            const categories = await response.json();
            const categorySelect = document.getElementById("category");

            // Add one <option> per category, AFTER the "Choose a category" placeholder
            for (const category of categories) {
                const option = document.createElement("option");
                option.value = category.id;          // what gets SENT (e.g. 1)
                option.textContent = category.name;  // what the user SEES (e.g. Hardware)
                categorySelect.appendChild(option);
            }
        }
        // 3. Show the tickets as soon as the page opens
        loadTickets();
        loadCategories();
        checkRole();
        // ADD THE LOG OUT CODE HERE
        const logoutButton = document.getElementById("logoutButton");
        logoutButton.addEventListener("click", () => {
            // forget the token, then go to login
            localStorage.removeItem("access_token");
            window.location.href = "login.html";
        });
        // 4. Submit a new ticket

        ticketForm.addEventListener("submit", async (event) => {
            event.preventDefault();
            const formData = new FormData(ticketForm);
            const data = Object.fromEntries(formData.entries());
            const message = document.getElementById("message");
            const response = await fetch(`${API_URL}/tickets`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`,
                },
                body: JSON.stringify(data),
            });
            const result = await response.json();
            if (response.ok) {
                message.textContent = result.message || "Ticket created successfully!";
                message.style.color = "green";
                ticketForm.reset();   // clear the form
                loadTickets();    // refresh the list so the new ticket appears
            } else {
                message.textContent = typeof result.detail === "string" ? result.detail : "Please check your details and try again.";
                message.style.color = "red";
            }
        });
    }
}

const adminTicketList = document.getElementById("adminTicketList");
if (adminTicketList) {
    const token = localStorage.getItem("access_token");
    if (!token) {
        window.location.href = "login.html";
    } else {
        async function loadAdminTickets() {
            const response = await fetch(`${API_URL}/admin/tickets`, {
                headers: {
                    "Authorization": `Bearer ${token}`,
                },
            });

            if (response.status === 401) {
                localStorage.removeItem("access_token");
                window.location.href = "login.html";
                return;
            }

            if (response.status === 403) {
                window.location.href = "tickets.html";
                return;
            }

            const tickets = await response.json();
            adminTicketList.innerHTML = "";
            for (const ticket of tickets) {
                const row = document.createElement("tr");

                const titleCell = document.createElement("td");
                const titleLink = document.createElement("a");
                titleLink.href = `ticket_details.html?id=${ticket.id}`;
                titleLink.textContent = ticket.title;
                titleCell.appendChild(titleLink);
                row.appendChild(titleCell);

                const ownerCell = document.createElement("td");
                ownerCell.textContent = ticket.user_id;
                row.appendChild(ownerCell);

                const categoryCell = document.createElement("td");
                categoryCell.textContent = ticket.category ? ticket.category.name : "—";
                row.appendChild(categoryCell);

                // Status: a dropdown the admin can change
                const statusCell = document.createElement("td");
                const statusSelect = document.createElement("select");// An empty dropdown for now, we'll fill it in below

                // Part A: one <option> per status
                const statuses = ["open", "in_progress", "resolved", "closed"];
                for (const status of statuses) {
                    const option = document.createElement("option");
                    option.value = status;        // sent to the API → "in_progress"
                    option.textContent = status;  // shown to the admin → "in_progress"
                    statusSelect.appendChild(option);
                }
                statusSelect.value = ticket.status;   // show the current status
                // Part B: when the admin picks a new status, send a PATCH
                statusSelect.addEventListener("change", async () => {
                    const message = document.getElementById("message");
                    const response = await fetch(`${API_URL}/admin/tickets/${ticket.id}`, {
                        method: "PATCH",
                        headers: {
                            "Content-Type": "application/json",
                            "Authorization": `Bearer ${token}`,
                        },
                        body: JSON.stringify({ status: statusSelect.value }),
                    });

                    if (response.ok) {
                        message.textContent = `Ticket "${ticket.title}" updated`;
                        message.style.color = "green";
                        loadAdminTickets();   // refresh the table
                    } else {
                        message.textContent = "Couldn't update the ticket. Try again.";
                        message.style.color = "red";
                    }
                });

                statusCell.appendChild(statusSelect);
                row.appendChild(statusCell);


                const priorityCell = document.createElement("td");
                const prioritySelect = document.createElement("select");
                // Part A: one <option> per Priority
                const priorityOptions = ["low", "medium", "high"];
                for (const priority of priorityOptions) {
                    const option = document.createElement("option");
                    option.value = priority;        // what gets SENT
                    option.textContent = priority;  // what the admin SEES
                    prioritySelect.appendChild(option);
                }
                prioritySelect.value = ticket.priority;   // show the current priority

                // Part B: when the admin picks a new priority, send a PATCH
                prioritySelect.addEventListener("change", async () => {
                    const message = document.getElementById("message");
                    const response = await fetch(`${API_URL}/admin/tickets/${ticket.id}`, {
                        method: "PATCH",
                        headers: {
                            "Content-Type": "application/json",
                            "Authorization": `Bearer ${token}`,
                        },
                        body: JSON.stringify({ priority: prioritySelect.value }),
                    });

                    if (response.ok) {
                        message.textContent = `Ticket "${ticket.title}" updated`;
                        message.style.color = "green";
                        loadAdminTickets();   // refresh the table
                    } else {
                        message.textContent = "Couldn't update the ticket. Try again.";
                        message.style.color = "red";
                    }
                });

                priorityCell.appendChild(prioritySelect);
                row.appendChild(priorityCell);

                const assignedToCell = document.createElement("td");
                const assignedToSelect = document.createElement("select");

                const defaultOption = document.createElement("option");
                defaultOption.value = "";
                defaultOption.textContent = "Unassigned";
                assignedToSelect.appendChild(defaultOption);

                for (const person of staffList) {
                    const option = document.createElement("option");
                    option.value = person.id;
                    option.textContent = person.full_name;
                    assignedToSelect.appendChild(option);
                }
                assignedToSelect.value = ticket.assigned_to || ""; // show the current assigned staff or unassigned
                assignedToSelect.addEventListener("change", async () => {
                    const message = document.getElementById("message");
                    const response = await fetch(`${API_URL}/admin/tickets/${ticket.id}`, {
                        method: "PATCH",
                        headers: {
                            "Content-Type": "application/json",
                            "Authorization": `Bearer ${token}`,
                        },
                        body: JSON.stringify({ assigned_to: assignedToSelect.value || null }),
                    });

                    if (response.ok) {
                        message.textContent = `Ticket "${ticket.title}" updated`;
                        message.style.color = "green";
                        loadAdminTickets();   // refresh the table
                    } else {
                        message.textContent = "Couldn't update the ticket. Try again.";
                        message.style.color = "red";

                    }
                });


                assignedToCell.appendChild(assignedToSelect);
                row.appendChild(assignedToCell);
                adminTicketList.appendChild(row);

            }
        }
        let staffList = [];
        async function loadStaff() {
            const response = await fetch(`${API_URL}/admin/staff`, {
                headers: {
                    "Authorization": `Bearer ${token}`,
                },
            });

            if (response.status === 401) {
                localStorage.removeItem("access_token");
                window.location.href = "login.html";
                return;
            }

            if (response.status === 403) {
                window.location.href = "tickets.html";
                return;
            }

            staffList = await response.json();   // save the staff list
        }
        // Load the staff FIRST, then build the table
        async function startAdminPage() {
            await loadStaff();
            loadAdminTickets();
            loadUsers();
        }
        startAdminPage();

        // Users section: admin only
        async function loadUsers() {
            const response = await fetch(`${API_URL}/admin/users`, {
                headers: {
                    "Authorization": `Bearer ${token}`,
                },
            });

            // 1. Agent → not allowed to see users: keep the section hidden, stay on the page
            if (response.status === 403) {
                return;
            }

            // 2. Admin → show the section
            document.getElementById("usersSection").style.display = "";

            const users = await response.json();
            const userList = document.getElementById("userList");
            userList.innerHTML = "";   // safe: empties the table, no user data involved

            // 3. One row per user, built with textContent (safe from XSS)
            for (const user of users) {
                const row = document.createElement("tr");

                const nameCell = document.createElement("td");
                nameCell.textContent = user.full_name;
                row.appendChild(nameCell);

                const emailCell = document.createElement("td");
                emailCell.textContent = user.email;
                row.appendChild(emailCell);

                const roleCell = document.createElement("td");
                const roleSelect = document.createElement("select");// An empty dropdown for now, we'll fill it in below

                // Part A: one <option> per role
                const roles = ["user", "agent", "admin"];
                for (const role of roles) {
                    const option = document.createElement("option");
                    option.value = role;
                    option.textContent = role;
                    roleSelect.appendChild(option);
                }
                roleSelect.value = user.role;   // show the current role
                // Part B: when the admin picks a new role, send a PATCH
                roleSelect.addEventListener("change", async () => {
                    const message = document.getElementById("message");
                    const response = await fetch(`${API_URL}/admin/users/${user.id}/role`, {
                        method: "PATCH",
                        headers: {
                            "Content-Type": "application/json",
                            "Authorization": `Bearer ${token}`,
                        },
                        body: JSON.stringify({ role: roleSelect.value }),
                    });

                    if (response.ok) {
                        message.textContent = `User "${user.full_name}" updated`;
                        message.style.color = "green";
                        loadUsers();   // refresh the table
                    } else {
                        const errorData = await response.json();
                        message.textContent = errorData.detail || "Couldn't update the user. Try again.";
                        message.style.color = "red";
                        loadUsers();   // refresh the table to show the old role
                    }
                });

                roleCell.appendChild(roleSelect);
                row.appendChild(roleCell);
                userList.appendChild(row);
            }
        }

        const logoutButton = document.getElementById("logoutButton");
        logoutButton.addEventListener("click", () => {
            // forget the token, then go to login
            localStorage.removeItem("access_token");
            window.location.href = "login.html";
        });
    }
}

// ===== Ticket details page =====
const ticketTitle = document.getElementById("ticketTitle");
if (ticketTitle) {
    // 1. Not logged in? Go to the login page
    const token = localStorage.getItem("access_token");
    if (!token) {
        window.location.href = "login.html";
    } else {
        // 2. Read the ticket id from the URL: ticket_details.html?id=5 → "5"
        const ticketId = new URLSearchParams(window.location.search).get("id");

        // Small helper: make one coloured badge
        function makeBadge(className, text) {
            const badge = document.createElement("span");
            badge.className = `badge ${className}`;
            badge.textContent = text;
            return badge;
        }

        // 3. Get this ticket from the API and fill the page
        async function loadTicketDetails() {
            const response = await fetch(`${API_URL}/tickets/${ticketId}`, {
                headers: {
                    "Authorization": `Bearer ${token}`,
                },
            });

            // Token expired → back to login
            if (response.status === 401) {
                localStorage.removeItem("access_token");
                window.location.href = "login.html";
                return;
            }

            // 403 (not yours) or 404 (doesn't exist) → same friendly message
            if (!response.ok) {
                const message = document.getElementById("message");
                message.textContent = "Ticket not found";
                message.style.color = "red";

                document.getElementById("ticketDetailsSection").style.display = "none";
                document.getElementById("commentsSection").style.display = "none";
                document.getElementById("attachmentsSection").style.display = "none";
                return;
            }

            const ticket = await response.json();

            // Title
            ticketTitle.textContent = ticket.title;

            // Category · date
            const category = ticket.category ? ticket.category.name : "No category";
            const created = new Date(ticket.created_at).toLocaleDateString();
            document.getElementById("ticketCategoryDate").textContent = `${category} · ${created}`;

            // Badges: status, priority, assignee
            const badges = document.getElementById("ticketBadges");
            badges.innerHTML = "";   // safe: only empties the box
            badges.appendChild(makeBadge(ticket.status, ticket.status));
            badges.appendChild(makeBadge(ticket.priority, ticket.priority));
            badges.appendChild(
                ticket.assigned_to
                    ? makeBadge("assigned", "Assigned")
                    : makeBadge("unassigned", "Unassigned")
            );

            // Description
            document.getElementById("ticketDescription").textContent = ticket.description;

            return ticket;  // give the ticket back, so we can load its comments
        } //end of loadTicketDetails 

        // 5. Get this ticket's comments and show them, oldest first
        async function loadComments(ticket) {
            const response = await fetch(`${API_URL}/tickets/${ticket.id}/comments`, {
                headers: {
                    "Authorization": `Bearer ${token}`,
                },
            });

            const comments = await response.json();
            const commentsList = document.getElementById("commentsList");
            commentsList.innerHTML = "";   // safe: only empties the box

            // No comments yet
            if (comments.length === 0) {
                commentsList.textContent = "No comments yet";
                return;
            }

            // One block per comment
            for (const comment of comments) {
                const item = document.createElement("div");
                item.className = "comment";

                // Who · when
                const meta = document.createElement("p");
                meta.className = "comment-meta";
                const who = comment.user_id === ticket.user_id ? "Ticket owner" : "Support team";
                const when = new Date(comment.created_at).toLocaleString();
                meta.textContent = `${who} · ${when}`;

                // The comment text (textContent → safe from XSS)
                const body = document.createElement("p");
                body.textContent = comment.body;

                item.appendChild(meta);
                item.appendChild(body);
                commentsList.appendChild(item);
            }
        }
        async function downloadAttachment(attachment) {
            const response = await fetch(`${API_URL}/attachments/${attachment.id}`, {
                headers: {
                    "Authorization": `Bearer ${token}`,
                },
            });
            const message = document.getElementById("message");
            if (!response.ok) {
                const result = await response.json();
                const errorText = result.detail ? result.detail : "Couldn't download the attachment. Try again.";
                message.textContent = errorText;
                message.style.color = "red";
                return;
            }
            const blob = await response.blob();
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = attachment.filename;
            link.click();
            URL.revokeObjectURL(url);
        }
        async function loadAttachments(ticket) {
            const response = await fetch(`${API_URL}/tickets/${ticket.id}/attachments`, {
                headers: {
                    "Authorization": `Bearer ${token}`,
                },
            });

            const attachments = await response.json();
            const attachmentsList = document.getElementById("attachmentsList");
            attachmentsList.innerHTML = "";   // safe: only empties the box

            // No attachments yet
            if (attachments.length === 0) {
                attachmentsList.textContent = "No attachments yet";
                return;
            }

            // One line per attachment: name . date
            for (const attachment of attachments) {
                const item = document.createElement("div");
                item.className = "attachment";

                const name = document.createElement("a");
                name.textContent = attachment.filename;
                name.href = "#";  //make it look like a link
                name.addEventListener("click", (event) => {
                    event.preventDefault();
                    downloadAttachment(attachment);
                });

                const date = document.createElement("span");
                date.textContent = ` (${new Date(attachment.created_at).toLocaleString()})`;

                item.appendChild(name);
                item.appendChild(date);
                attachmentsList.appendChild(item);
            }
        }


        // 6. Load the ticket first, then its comments
        async function startTicketPage() {
            const ticket = await loadTicketDetails();
            if (ticket) {
                loadComments(ticket);
                loadAttachments(ticket);
                const commentForm = document.getElementById("commentForm");
                commentForm.addEventListener("submit", async (event) => {
                    event.preventDefault();
                    const response = await fetch(`${API_URL}/tickets/${ticket.id}/comments`, {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                            "Authorization": `Bearer ${token}`,
                        },
                        body: JSON.stringify({
                            body: document.getElementById("commentBody").value
                        })
                    });

                    if (response.ok) {
                        commentForm.reset();          // empty the box
                        loadComments(ticket);         // show the new comment
                        message.textContent = "";
                    } else {
                        const message = document.getElementById("message");
                        message.textContent = "Couldn't add your comment. Try again.";
                        message.style.color = "red";
                    }
                });
                const attachmentForm = document.getElementById("attachmentForm");
                attachmentForm.addEventListener("submit", async (event) => {
                    event.preventDefault();
                    const message = document.getElementById("message");
                    const response = await fetch(`${API_URL}/tickets/${ticket.id}/attachments`, {
                        method: "POST",
                        headers: {
                            "Authorization": `Bearer ${token}`,
                        },
                        body: new FormData(attachmentForm)
                    });

                    if (response.ok) {
                        attachmentForm.reset();          // empty the box
                        loadAttachments(ticket);         // show the new attachment
                    } else {
                        const result = await response.json();
                        message.textContent = result.detail;
                        message.style.color = "red";
                    }
                });
            }
        }
        startTicketPage();

        // Log out
        const logoutButton = document.getElementById("logoutButton");
        logoutButton.addEventListener("click", () => {
            localStorage.removeItem("access_token");
            window.location.href = "login.html";
        });
    }
}

const totalTickets = document.getElementById("total-tickets");
if (totalTickets) {
    const token = localStorage.getItem("access_token");
    if (!token) {
        window.location.href = "login.html";
    } else {
        async function loadTicketStats() {
            const response = await fetch(`${API_URL}/admin/stats`, {
                headers: {
                    "Authorization": `Bearer ${token}`,
                },
            });

            if (response.status === 401) {
                localStorage.removeItem("access_token");
                window.location.href = "login.html";
                return;
            }

            if (response.status === 403) {
                window.location.href = "tickets.html";
                return;
            }

            const stats = await response.json();
            totalTickets.textContent = stats.total;
            document.getElementById("open-tickets").textContent = stats.by_status.open ?? 0;
            document.getElementById("in-progress-tickets").textContent = stats.by_status.in_progress ?? 0;
            document.getElementById("resolved-tickets").textContent = stats.by_status.resolved ?? 0;

            return stats;
        }
        function drawPriorityChart(stats) {
            new Chart(document.getElementById("priority-chart"), {
                type: "doughnut",
                data: {
                    labels: ["Low", "Medium", "High"],
                    datasets: [{
                        label: "Tickets",
                        data: [
                            stats.by_priority.low ?? 0,
                            stats.by_priority.medium ?? 0,
                            stats.by_priority.high ?? 0
                        ],
                        backgroundColor: ["#94A3B8", "#F59E0B", "#EF4444"],   // low, medium, high
                    }],
                },
                options: {
                    maintainAspectRatio: false,   // fill the 280px box
                },
            });
        }
        function drawCategoryChart(stats) {
            new Chart(document.getElementById("category-chart"), {
                type: "bar",
                data: {
                    labels: Object.keys(stats.by_category),
                    datasets: [{
                        label: "Tickets",
                        data: Object.values(stats.by_category),
                        backgroundColor: "#3B82F6",   // blue
                    }],
                },
                options: {
                    maintainAspectRatio: false,   // fill the 280px box
                }
            });
        }
        async function startDashboard() {
            const stats = await loadTicketStats();
            if (stats) {
                drawPriorityChart(stats);
                drawCategoryChart(stats);
            }
        }
        startDashboard();
        // Log out
        const logoutButton = document.getElementById("logoutButton");
        logoutButton.addEventListener("click", () => {
            localStorage.removeItem("access_token");
            window.location.href = "login.html";
        });
    }
}