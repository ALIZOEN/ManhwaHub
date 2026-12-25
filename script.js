// ==================================================
// ManhwaHub - Main Database
// ==================================================

const manhwaData = {

    "solo-leveling": {

        name: "Solo Leveling",

        folder: "Solo-Leveling",

        image: "./images/Covers/Solo-Leveling.jpg",

        status: "Completed",

        author: "Chugong",

        chapters: 2,

        best: true,

        updated: true,

        genres: [
            "Action",
            "Fantasy",
            "Adventure",
            "System"
        ],

        description:
            "داستان سونگ جین وو، یکی از ضعیف‌ترین شکارچیان جهان را دنبال می‌کند که پس از یک اتفاق مرموز قدرتی ویژه به دست می‌آورد و وارد مسیری برای تبدیل شدن به یکی از قدرتمندترین افراد جهان می‌شود."
    },


    "second-life-ranker": {

        name: "Second Life Ranker",

        folder: "Second-Life-Ranker",

        image: "./images/Covers/Second-Life-Ranker.jpg",

        status: "Ongoing",

        author: "Sadoyeon",

        chapters: 1,

        best: true,

        updated: true,

        genres: [
            "Action",
            "Adventure",
            "Fantasy",
            "System"
        ],

        description:
            "داستان مردی که پس از ناپدید شدن برادرش، سرنخ‌هایی از گذشته او پیدا می‌کند و وارد دنیایی خطرناک و پر از آزمون می‌شود."
    }

};


// ==================================================
// گرفتن مانهوا از URL
// ==================================================

function getCurrentManhwa() {

    const params =
        new URLSearchParams(
            window.location.search
        );

    return (
        params.get("manhwa")
        || "solo-leveling"
    );
}


// ==================================================
// ساخت لینک Reader
// ==================================================

function getReaderLink(
    manhwa,
    chapter = 1
) {

    return (
        `reader.html?manhwa=${encodeURIComponent(manhwa)}&chapter=${chapter}`
    );

}


// ==================================================
// ساخت لینک Details
// ==================================================

function getDetailsLink(manhwa) {

    return (
        `manhwa-details.html?manhwa=${encodeURIComponent(manhwa)}`
    );

}


// ==================================================
// ساخت کارت مانهوا
// ==================================================

function createManhwaCard(id) {

    const data =
        manhwaData[id];

    if (!data) {
        return null;
    }


    const card =
        document.createElement("a");


    card.className =
        "manhwa-card";


    card.href =
        getDetailsLink(id);


    card.innerHTML = `

        <div class="manhwa-cover">

            <img
                src="${data.image}"
                alt="${data.name}"
                loading="lazy"
                onerror="this.classList.add('image-error')"
            >

        </div>

        <div class="manhwa-card-info">

            <h3>
                ${data.name}
            </h3>

            <p>
                ${data.status}
            </p>

        </div>

    `;


    return card;

}


// ==================================================
// INDEX PAGE
// ==================================================

function initializeHomePage() {

    const bestList =
        document.getElementById(
            "best-manhwa-list"
        );

    const updatedList =
        document.getElementById(
            "updated-manhwa-list"
        );

    const allList =
        document.getElementById(
            "all-manhwa-list"
        );


    if (!bestList) {
        return;
    }


    const ids =
        Object.keys(
            manhwaData
        );


    // ----------------------------------------------
    // بهترین مانهوا
    // ----------------------------------------------

    ids
        .filter(
            id => manhwaData[id].best
        )
        .forEach(
            id => {

                const card =
                    createManhwaCard(id);

                if (card) {
                    bestList.appendChild(card);
                }

            }
        );


    // ----------------------------------------------
    // بروزرسانی شده
    // ----------------------------------------------

    ids
        .filter(
            id => manhwaData[id].updated
        )
        .forEach(
            id => {

                const card =
                    createManhwaCard(id);

                if (card) {
                    updatedList.appendChild(card);
                }

            }
        );


    // ----------------------------------------------
    // همه مانهوا
    // ----------------------------------------------

    renderAllManhwa(
        ids
    );


    // ----------------------------------------------
    // ژانر
    // ----------------------------------------------

    initializeGenres();

    // ----------------------------------------------
    // اسکرول خودکار
    // ----------------------------------------------

    initializeBestAutoScroll();

}


// ==================================================
// نمایش همه مانهواها
// ==================================================

function renderAllManhwa(ids) {

    const allList =
        document.getElementById(
            "all-manhwa-list"
        );


    if (!allList) {
        return;
    }


    allList.innerHTML = "";


    if (!ids.length) {

        allList.innerHTML = `

            <p class="no-results">
                مانهوا‌ای پیدا نشد.
            </p>

        `;

        return;

    }


    ids.forEach(
        id => {

            const card =
                createManhwaCard(id);

            if (card) {
                allList.appendChild(card);
            }

        }
    );

}


// ==================================================
// ژانرها
// ==================================================

function initializeGenres() {

    const buttons =
        document.querySelectorAll(
            ".genre-button"
        );


    buttons.forEach(
        button => {

            button.addEventListener(
                "click",
                function () {

                    const genre =
                        this.dataset.genre;


                    const result =
                        Object.keys(
                            manhwaData
                        )
                        .filter(
                            id =>
                                manhwaData[id]
                                    .genres
                                    .includes(genre)
                        );


                    renderAllManhwa(
                        result
                    );


                    const allSection =
                        document.getElementById(
                            "all-manhwa"
                        );


                    if (allSection) {

                        allSection.scrollIntoView({
                            behavior: "smooth"
                        });

                    }

                }
            );

        }
    );

}


// ==================================================
// حرکت خودکار بخش بهترین مانهوا
// ==================================================

function initializeBestAutoScroll() {

    const container =
        document.getElementById(
            "best-manhwa-list"
        );


    if (!container) {
        return;
    }


    let direction = 1;

    let paused = false;


    container.addEventListener(
        "mouseenter",
        () => paused = true
    );


    container.addEventListener(
        "mouseleave",
        () => paused = false
    );


    container.addEventListener(
        "touchstart",
        () => paused = true,
        { passive: true }
    );


    container.addEventListener(
        "touchend",
        () => {

            setTimeout(
                () => paused = false,
                1500
            );

        }
    );


    setInterval(
        () => {

            if (paused) {
                return;
            }


            const max =
                container.scrollWidth -
                container.clientWidth;


            if (max <= 0) {
                return;
            }


            container.scrollLeft +=
                direction * 0.6;


            if (
                container.scrollLeft >= max
            ) {

                direction = -1;

            }


            if (
                container.scrollLeft <= 0
            ) {

                direction = 1;

            }

        },
        30
    );

}


// ==================================================
// DETAILS PAGE
// ==================================================

function initializeDetailsPage() {

    const id =
        getCurrentManhwa();


    const data =
        manhwaData[id];


    if (!data) {

        document.body.innerHTML = `

            <div class="not-found">

                <h1>
                    مانهوا پیدا نشد
                </h1>

                <a href="index.html">
                    بازگشت به خانه
                </a>

            </div>

        `;

        return;

    }


    const title =
        document.getElementById(
            "details-title"
        );

    const cover =
        document.getElementById(
            "manhwa-cover"
        );

    const status =
        document.getElementById(
            "details-status"
        );

    const author =
        document.getElementById(
            "details-author"
        );

    const genres =
        document.getElementById(
            "details-genres"
        );

    const description =
        document.getElementById(
            "details-description"
        );

    const chapters =
        document.getElementById(
            "chapters-list"
        );

    const startReading =
        document.getElementById(
            "start-reading"
        );


    // ----------------------------------------------
    // اطلاعات
    // ----------------------------------------------

    title.textContent =
        data.name;


    cover.src =
        data.image;


    cover.alt =
        data.name;


    status.textContent =
        data.status;


    author.textContent =
        data.author;


    description.textContent =
        data.description;


    genres.innerHTML =
        data.genres
            .map(
                genre =>
                    `<span>${genre}</span>`
            )
            .join("");


    // ----------------------------------------------
    // شروع خواندن
    // ----------------------------------------------

    startReading.href =
        getReaderLink(
            id,
            1
        );


    // ----------------------------------------------
    // Chapter ها
    // ----------------------------------------------

    chapters.innerHTML = "";


    for (
        let chapter = data.chapters;
        chapter >= 1;
        chapter--
    ) {

        const link =
            document.createElement("a");


        link.className =
            "chapter-item";


        link.href =
            getReaderLink(
                id,
                chapter
            );


        link.textContent =
            `Chapter ${chapter}`;


        chapters.appendChild(
            link
        );

    }

}


// ==================================================
// اجرا
// ==================================================

document.addEventListener(
    "DOMContentLoaded",
    () => {

        initializeHomePage();

        if (
            document.getElementById(
                "details-title"
            )
        ) {

            initializeDetailsPage();

        }

    }
);