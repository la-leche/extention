function loadSettings() {
    chrome.storage.local.get(
        ["bezirke", "beschreibungKeywords", "badLandlords", "minimalPoints", "mainUrl"],
        (data) => {
            document.getElementById("suchseite").value = data.mainUrl || "";
            document.getElementById("bezirke").value =
                (data.bezirke || []).join(", ");
            document.getElementById("beschreibungKeywords").value =
                (data.beschreibungKeywords || []).join(", ");
            document.getElementById("badLandlords").value =
                (data.badLandlords || []).join(", ");
            document.getElementById("minimalPoints").value =
                data.minimalPoints || 3;
            console.log(data.bezirke || []);
        }
    );
}

function saveSettings() {
    chrome.storage.local.set({
        mainUrl: document.getElementById("suchseite").value.trim(),
        bezirke: document.getElementById("bezirke").value.split(",").map(s => s.trim()).filter(Boolean),
        beschreibungKeywords: document.getElementById("beschreibungKeywords").value.split(",").map(s => s.trim()).filter(Boolean),
        badLandlords: document.getElementById("badLandlords").value.split(",").map(s => s.trim()).filter(Boolean),
        minimalPoints: parseInt(document.getElementById("minimalPoints").value, 10)
    }, () => {
        alert("Settings saved!");
        window.location.reload()
    });
}

function refreshTable() {
    chrome.storage.local.get("review", (data) => {
        const tbody = document.querySelector("#reviewTable tbody");
        tbody.innerHTML = "";
        const reviews = data.review || [];
        reviews.forEach(r => {
            const tr = document.createElement("tr");
            const tdLink = document.createElement("td");
            const tdPoints = document.createElement("td");
            tdLink.innerHTML = `<a href="${r.link}" target="_blank">${r.link}</a>`;
            tdPoints.textContent = r.review;
            tr.appendChild(tdLink);
            tr.appendChild(tdPoints);
            tbody.appendChild(tr);
        });
    });
}
function clearTable() {
    const response = prompt("Wollen Sie wirklich die Reviews löschen? (Schreiben Sie YES um zu löschen", "no")
    if (response == "YES") {
        chrome.storage.local.set({
            review: []
        })
    }
    refreshTable()

}

function exportReviewCSV(filename = "review.csv") {
    chrome.storage.local.get("review", (data) => {
        const reviews = data.review || [];
        if (!Array.isArray(reviews) || reviews.length === 0) {
            alert("No review data found.");
            return;
        }
        const separator = ";";
        const header = ["link", "review"];
        const rows = reviews.map(r => [
            `"${(r.link || "").replace(/"/g, '""')}"`,
            r.review
        ]);
        const csvContent =
            "\uFEFF" +
            [header.join(separator), ...rows.map(r => r.join(separator))].join("\n");
        const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
    });
}

// Event listeners
document.getElementById("saveSettings").addEventListener("click", saveSettings);
document.getElementById("exportCSV").addEventListener("click", () => exportReviewCSV());
document.getElementById("refreshTable").addEventListener("click", refreshTable);
document.getElementById("clearTable").addEventListener("click", clearTable);

// Load on open
loadSettings();
refreshTable();
