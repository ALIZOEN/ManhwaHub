// ========================================
// اطلاعات تمام مانهواهای سایت
// ========================================

const manhwas = {

    "solo-leveling": {

        title: "Solo Leveling",

        folder: "Solo-Leveling",

        cover: "images/solo-leveling.jpg",

        status: "Completed",

        author: "Chugong",

        genres: "Action • Fantasy • Adventure",

        description:
            "داستان سونگ جین وو، یکی از ضعیف‌ترین شکارچیان دنیا را دنبال می‌کند که پس از یک اتفاق مرموز قدرتی ویژه به دست می‌آورد و وارد مسیری برای تبدیل شدن به یکی از قدرتمندترین افراد جهان می‌شود.",

        chapters: 2

    },


    "second-life-ranker": {

        title: "Second Life Ranker",

        folder: "Second-Life-Ranker",

        cover: "images/second-life-ranker.jpg",

        status: "Ongoing",

        author: "Sadoyeon",

        genres: "Action • Fantasy • Adventure",

        description:
            "داستان مردی را دنبال می‌کند که پس از پیدا کردن سرنخ‌هایی درباره ناپدید شدن برادر دوقلویش، وارد دنیایی مرموز و خطرناک می‌شود.",

        chapters: 1

    }

};



// ========================================
// گرفتن نام مانهوا از URL
// ========================================

const params =
    new URLSearchParams(
        window.location.search
    );


const manhwaID =
    params.get("manhwa");



// ========================================
// پیدا کردن مانهوا
// ========================================

const manhwa =
    manhwas[manhwaID];



// اگر مانهوا پیدا نشد

if (!manhwa) {

    document.querySelector("main").innerHTML = `
    
        <div style="text-align:center; padding:60px 20px;">
        
            <h1>مانهوا پیدا نشد</h1>
            
            <p>
                این مانهوا در ManhwaHub وجود ندارد.
            </p>
            
            <a href="manhwa.html">
                بازگشت به مانهواها
            </a>
            
        </div>
    
    `;

} else {

    loadManhwa();

}



// ========================================
// نمایش اطلاعات مانهوا
// ========================================

function loadManhwa() {


    document.title =
        `${manhwa.title} | ManhwaHub`;



    // عنوان

    document.getElementById(
        "manhwa-title"
    ).textContent =
        manhwa.title;



    // وضعیت

    document.getElementById(
        "manhwa-status"
    ).textContent =
        "وضعیت: " + manhwa.status;



    // نویسنده

    document.getElementById(
        "manhwa-author"
    ).textContent =
        "نویسنده: " + manhwa.author;



    // ژانر

    document.getElementById(
        "manhwa-genres"
    ).textContent =
        "ژانر: " + manhwa.genres;



    // توضیحات

    document.getElementById(
        "manhwa-description"
    ).textContent =
        manhwa.description;



    // کاور

    const cover =
        document.getElementById(
            "manhwa-cover"
        );

    cover.src =
        manhwa.cover;

    cover.alt =
        manhwa.title;



    // شروع خواندن

    const startReading =
        document.getElementById(
            "start-reading"
        );

    startReading.href =
        `reader.html?manhwa=${manhwaID}&chapter=1`;



    // Chapter ها

    createChapters();

}



// ========================================
// ساخت Chapter ها
// ========================================

function createChapters() {

    const list =
        document.getElementById(
            "chapter-list"
        );


    list.innerHTML = "";



    // از آخرین Chapter به اولین

    for (
        let chapter = manhwa.chapters;
        chapter >= 1;
        chapter--
    ) {


        const link =
            document.createElement("a");


        link.href =
            `reader.html?manhwa=${manhwaID}&chapter=${chapter}`;


        link.textContent =
            `Chapter ${chapter}`;


        list.appendChild(
            link
        );

    }

}