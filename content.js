// const bezirke = ["Bornheim", "Nordend", "Sachsenhausen", "Bockenheim", "Westend", "Fechenheim", "Gallus", "Gutleutviertel", "Bahnhofsviertel", "Altstadt", "Innenstadt", "Bockenheim", "Ostend", "Bornheim", "Seckbach", "Riederwald", "Eschersheim", "Ginnheim", "Dornbusch"];
// const beschreibungKeywords = ["student", "uni", "campus", "anmeldung"];
// const badLandlords = ["Frau Sedler", "Spacest Team", "Melanie -",]
// const minimalPoints = 3;
// const mainUrl = "https://www.wg-gesucht.de/wg-zimmer-und-1-zimmer-wohnungen-und-wohnungen-in-Frankfurt-am-Main.41.0+1+2.1.0.html?pagination=1&pu=&dTo=1759053600&rMax=800"

// chrome.storage.local.set({
//     bezirke,
//     beschreibungKeywords,
//     badLandlords,
//     minimalPoints,
//     mainUrl
// });
// const { bezirke = [], beschreibungKeywords = [], badLandlords = [], minimalPoints = 0 } = chrome.storage.local.get(["bezirke", "beschreibungKeywords", "badLandlords", "minimalPoints"]);


function sanitizeJsonString(jsonString) {
    return jsonString
        .replace(/[\u0000-\u001F]+/g, ' ') // Steuerzeichen entfernen
        .replace(/\r?\n|\r/g, ' ')         // Zeilenumbrüche entfernen
        .replace(/\t/g, ' ')               // Tabs entfernen
        .replace(/,\s*([\]}])/g, '$1');   // Trailing-Kommas entfernen
}

function extractJsonObjectsFromString(input) {
    const objects = [];
    let braceDepth = 0;
    let start = null;

    for (let i = 0; i < input.length; i++) {
        const char = input[i];

        if (char === '{') {
            if (braceDepth === 0) start = i;
            braceDepth++;
        } else if (char === '}') {
            braceDepth--;
            if (braceDepth === 0 && start !== null) {
                const jsonSlice = input.slice(start, i + 1);
                try {
                    const obj = JSON.parse(jsonSlice);
                    objects.push(obj);
                } catch (err) {
                    console.warn('Skipping invalid JSON object:', err.message);
                }
                start = null;
            }
        }
    }

    return objects;
}

async function fetchPageLinks(pageNum) {
    const { mainUrl = "" } = await chrome.storage.local.get("mainUrl");
    const fetchUrl = mainUrl.replace(/2\.1\.0/, `2.1.${pageNum}`)

    try {
        const response = await fetch(fetchUrl, { credentials: 'include' }); // falls Login nötig
        if (!response.ok) {
            console.warn(`Fehler beim Laden von Seite ${pageNum}: ${response.status}`);
            return [];
        }
        const html = await response.text();

        // HTML in DOM parsen
        const parser = new DOMParser();
        const doc = parser.parseFromString(html, 'text/html');

        // 2. <script type="application/ld+json"> holen
        const scripts = Array.from(doc.querySelectorAll('script[type="application/ld+json"]'));
        if (scripts.length < 2) {
            console.warn(`Weniger als 2 ld+json Scripts auf Seite ${pageNum}`);
            return [];
        }
        const rawJson = scripts[1].textContent?.trim();
        if (!rawJson) {
            console.warn(`Kein JSON im 2. ld+json Script auf Seite ${pageNum}`);
            return [];
        }

        const cleanedJson = sanitizeJsonString(rawJson);
        const jsonObjects = extractJsonObjectsFromString(cleanedJson);
        if (jsonObjects.length < 2) {
            console.warn(`Weniger als 2 valide JSON Objekte auf Seite ${pageNum}`);
            return [];
        }

        const itemList = jsonObjects[1]?.mainEntity?.itemListElement;
        if (!Array.isArray(itemList)) {
            console.warn(`itemListElement fehlt oder kein Array auf Seite ${pageNum}`);
            return [];
        }

        const links = itemList
            .map(el => el?.item?.url)
            .filter(Boolean);

        console.log(`Seite ${pageNum}: ${links.length} Links gefunden`);
        return links;
    } catch (error) {
        console.error(`Fehler beim Verarbeiten von Seite ${pageNum}:`, error);
        return [];
    }
}

async function fetchAllPages(maxPage = 4) {
    let { fetched = [] } = await chrome.storage.local.get("fetched");

    for (let p = 0; p < maxPage; p++) {
        const links = await fetchPageLinks(p);
        fetched = Array.from(new Set([...fetched, ...links]));
        // Zwischenspeichern
        await chrome.storage.local.set({ fetched });
        // Optional Pause einbauen, um Server nicht zu überlasten
        await new Promise(r => setTimeout(r, 1000 * Math.random() * 20)); // 1 Minute warten
    }
    console.log(`Insgesamt ${fetched.length} Links gesammelt und gespeichert.`);
    return fetched;
}

function containsAnyKeyword(text, keywords) {

    if (!text) return false;
    const lowerText = text.toLowerCase();
    let res = keywords.some(k => lowerText.includes(k.toLowerCase()))
    console.log(res)
    return res
}

function countKeywords(text, keywords) {

    if (!text) return 0;
    const lowerText = text.toLowerCase();
    return keywords.reduce((count, keyword) => count + (lowerText.includes(keyword.toLowerCase()) ? 1 : 0), 0);
}

async function exportReviewCSV(filename = "review.csv") {
    const { review = [] } = await chrome.storage.local.get("review");

    if (!Array.isArray(review) || review.length === 0) {
        console.warn("No review data found.");
        return;
    }

    // Semicolon as separator for German Excel
    const separator = ";";
    const header = ["link", "review"];
    const rows = review.map(r => [
        `"${(r.link || "").replace(/"/g, '""')}"`, // escape quotes
        r.review
    ]);

    // Join rows with separator
    const csvContent =
        "\uFEFF" + // BOM for Excel UTF-8 compatibility
        [header.join(separator), ...rows.map(r => r.join(separator))].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();

    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}


async function review() {
    const { bezirke = [], beschreibungKeywords = [], minimalPoints = 0 } = await chrome.storage.local.get(["bezirke", "beschreibungKeywords", "badLandlords", "minimalPoints"]);
    const { fetched = [], review = [] } = await chrome.storage.local.get(["fetched", "review"]);

    // const validLinks = filterLinks(fetched);
    // function filterLinks(links) {
    const validLinks = fetched.filter(link => bezirke.some(b => link.includes(b)));

    //     console.log(uniqueLinks, linksAllowed)

    //     return linksAllowed
    // }
    console.log(validLinks, fetched, review)

    for (const link of validLinks) {

        if (review.includes(link)) {
            continue;
        }

        let points = 0;

        // Punkte für Bezirke: wie viele Bezirke kommen im Link vor?
        points += countKeywords(link, bezirke);

        try {
            console.log("reviewing...")
            const res = await fetch(link);
            if (!res.ok) {
                console.warn(`Fehler beim Laden: ${link} Status: ${res.status}`);
            } else {
                const html = await res.text();
                // +1 Punkt, wenn mindestens ein Keyword aus Beschreibung vorkommt
                // if (containsAnyKeyword(html, badLandlords)) {
                //     continue;
                // } else

                if (containsAnyKeyword(html, badLandlords)) {
                    continue
                }

                if (containsAnyKeyword(html, beschreibungKeywords)) {
                    points++;
                }
            }
        } catch (err) {
            console.error(`Fetch error bei ${link}:`, err);
        }

        if (points >= minimalPoints) {
            review.push({ link, review: points });
            console.log(`Reviewed ${link}: Punkte = ${points}`);
            await chrome.storage.local.set({ review });
        }
        await new Promise(r => setTimeout(r, 1000 * Math.random() * 30)); // 1 Minute warten
    }
    console.log(`Review abgeschlossen: ${review.length} Einträge gespeichert.`);
}


async function main() {

    await fetchAllPages()
    await review();

    await new Promise(r => setTimeout(r, 1000 * 60 * Math.random() * 2));
    main()

}


// chrome.storage.local.set({
//     bezirke,
//     beschreibungKeywords,
//     badLandlords,
//     minimalPoints
// });
main()