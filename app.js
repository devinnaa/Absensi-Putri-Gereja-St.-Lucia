// ===== KONEKSI SUPABASE =====
// Kunci "publishable" ini memang boleh ada di kode website (dilindungi aturan RLS di database).
// JANGAN PERNAH menaruh kunci "secret" / "service_role" di sini.
const SUPABASE_URL = "https://ucaoodhxjgctnnauoiaa.supabase.co";
const SUPABASE_KEY = "sb_publishable_ChEMHTqsM4789_7TuuFIFA_sAf60Zn3";
const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const jadwalPerLokasi = {
    "Gereja St. Polikaspus": ["19:00", "06:00", "08:30", "17:00"],
    "Gereja St. Kristoforus": ["19:00", "07:00", "10:00", "16:30"]
};

// ===== ALAT BANTU =====
const $ = (id) => document.getElementById(id);
const simpan = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
const ambil = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const hapus = (k) => { try { localStorage.removeItem(k); } catch (e) {} };

// Mencegah teks dari database dibaca sebagai kode HTML
function esc(t) {
    return String(t ?? "").replace(/[&<>"']/g, (c) =>
        ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function teksPoin(p) {
    return (p > 0 ? "+" : "") + p;
}

async function ambilAnggota() {
    const { data, error } = await db.from("members").select("id, nama").eq("aktif", true).order("nama");
    if (error) throw error;
    return data;
}

// Supabase mengirim maksimal 1000 baris per permintaan, jadi diambil bertahap
async function ambilSemua(buatQuery) {
    let hasil = [];
    let dari = 0;
    while (true) {
        const { data, error } = await buatQuery().range(dari, dari + 999);
        if (error) throw error;
        hasil = hasil.concat(data);
        if (data.length < 1000) break;
        dari += 1000;
    }
    return hasil;
}

// ===== 1. LOGIN ANGGOTA (index.html) =====
// Daftar nama TIDAK ditampilkan. Nama dicocokkan ke database hanya saat tombol Masuk ditekan.
if ($("loginform")) {
    $("loginform").addEventListener("submit", async function (event) {
        event.preventDefault();

        const diketik = $("nama").value.trim().replace(/\s+/g, " ");
        const tombol = event.target.querySelector("button[type=submit]");
        tombol.disabled = true;

        // ilike tanpa tanda % = cocokkan nama persis, tidak peduli huruf besar/kecil
        const pola = diketik.replace(/[\\%_]/g, "\\$&");
        const { data, error } = await db
            .from("members")
            .select("id, nama")
            .eq("aktif", true)
            .ilike("nama", pola)
            .limit(1);

        tombol.disabled = false;

        if (error) {
            alert("yaah gagal terhubung, coba cek koneksi internetnyaa baru coba lagi yaa!");
            return;
        }
        if (data.length === 0) {
            alert("Nama belum terdaftar di daftar anggota, coba cek lagi. pastikan NAMA LENGKAP yaa!");
            return;
        }
        simpan("anggotaId", data[0].id);
        simpan("anggotaNama", data[0].nama);
        window.location.href = "anggota.html";
    });
}

// ===== 2. HALAMAN ANGGOTA (anggota.html) =====
if ($("formabsen")) {
    const anggotaId = Number(ambil("anggotaId"));
    const anggotaNama = ambil("anggotaNama");

    if (!anggotaId) {
        window.location.href = "index.html";
    } else {
        $("sapaananggota").textContent = "Halo, " + anggotaNama + "!";

        const tombolLokasi = document.querySelectorAll(".btn-lokasi");

        function isiTanggalHariIni() {
            const d = new Date();
            d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
            $("tanggalabsen").value = d.toISOString().slice(0, 10);
        }
        isiTanggalHariIni();

        tombolLokasi.forEach(function (tombol) {
            tombol.addEventListener("click", function () {
                tombolLokasi.forEach((b) => b.classList.remove("aktif"));
                tombol.classList.add("aktif");

                const lokasi = tombol.getAttribute("data-lokasi");
                $("lokasiabsen").value = lokasi;

                $("jamabsen").innerHTML = '<option value="">-- Pilih jam tugas --</option>' +
                    (jadwalPerLokasi[lokasi] || []).map((j) => `<option value="${j}">${j}</option>`).join("");
            });
        });

        async function muatRiwayat() {
            const kotak = $("daftarriwayat");
            const { data, error } = await db
                .from("submissions")
                .select("tanggal, jam, lokasi, keterangan, status, poin")
                .eq("member_id", anggotaId)
                .order("created_at", { ascending: false });

            if (error) {
                kotak.innerHTML = "<p>Riwayat gagal, coba reload.</p>";
                return;
            }
            if (data.length === 0) {
                kotak.innerHTML = "<p>Belum ada absensi yang dikirim :(</p>";
                return;
            }
            kotak.innerHTML = data.map((item) => `
                <div class="item-riwayat">
                    <p><strong>${esc(item.tanggal)}</strong> — ${esc(item.jam)}</p>
                    <p>Lokasi: ${esc(item.lokasi)}</p>
                    <p>Keterangan: ${esc(item.keterangan)}</p>
                    <p>Status: <strong>${esc(item.status)}</strong>${item.status === "disetujui" ? ` | Poin: <strong>${teksPoin(item.poin ?? 0)} poin</strong>` : ""}</p>
                </div>`).join("");
        }
        muatRiwayat();

        $("formabsen").addEventListener("submit", async function (event) {
            event.preventDefault();

            if (!$("lokasiabsen").value) {
                alert("Pilih lokasi gereja dulu yaa!");
                return;
            }

            const tombolKirim = $("btnkirimabsen");
            tombolKirim.disabled = true;

            const { error } = await db.from("submissions").insert({
                member_id: anggotaId,
                tanggal: $("tanggalabsen").value,
                lokasi: $("lokasiabsen").value,
                jam: $("jamabsen").value,
                keterangan: $("catatanabsen").value
            });

            tombolKirim.disabled = false;

            if (error) {
                $("pesanstatus").textContent = error.code === "23505"
                    ? "Kamu sudah mengirim absensi untuk tanggal, gereja, dan jam yang sama."
                    : "Absensi gagal dikirim. Cek koneksi internet lalu coba lagi.";
                return;
            }

            $("formabsen").reset();
            $("lokasiabsen").value = "";
            $("jamabsen").innerHTML = '<option value="">-- Pilih lokasi gereja dulu --</option>';
            tombolLokasi.forEach((b) => b.classList.remove("aktif"));
            isiTanggalHariIni();
            $("pesanstatus").textContent = "okeeyy noted! tunggu verifikasi pengurus yaa (pending).";
            muatRiwayat();
        });
    }
}

// ===== 3. LEADERBOARD (leaderboard.html) =====
if ($("daftarleaderboard")) {
    const idSaya = Number(ambil("anggotaId"));

    async function tampilkanLeaderboard() {
        const kotak = $("daftarleaderboard");
        kotak.innerHTML = "<p>Tungguu...</p>";

        try {
            const [anggota, kiriman] = await Promise.all([
                ambilAnggota(),
                ambilSemua(() => db.from("submissions")
                    .select("member_id, poin, kategori")
                    .eq("status", "disetujui")
                    .order("id"))
            ]);

            const rekap = new Map(anggota.map((a) => [a.id, { id: a.id, nama: a.nama, poin: 0, tugas: 0 }]));
            kiriman.forEach(function (k) {
                const r = rekap.get(k.member_id);
                if (!r) return;
                r.poin += k.poin || 0;
                if (k.kategori !== "Tidak bertugas") r.tugas += 1;
            });

            const urut = Array.from(rekap.values()).sort((a, b) =>
                b.poin - a.poin || b.tugas - a.tugas || a.nama.localeCompare(b.nama));

            kotak.innerHTML = urut.map((o, i) => `
                <div class="item-leaderboard${o.id === idSaya ? " item-saya" : ""}">
                    <span class="peringkat-no">#${i + 1}</span>
                    <div class="info-anggota">
                        <strong>${esc(o.nama)}</strong>
                        <small>Total tugas: ${o.tugas}</small>
                    </div>
                    <span class="skor-poin">${o.poin} pts</span>
                </div>`).join("");
        } catch (e) {
            kotak.innerHTML = "<p>Leaderboard gagal loading, coba reload</p>";
        }
    }
    tampilkanLeaderboard();
}

// ===== 4. HALAMAN ADMIN (admin.html) =====
if ($("form-kunci-admin")) {
    let bobot = {}; // kategori -> poin, diambil dari tabel point_settings

    async function adalahAdmin() {
        const { data: sesi } = await db.auth.getSession();
        if (!sesi.session) return false;
        const { data, error } = await db.rpc("is_admin");
        return !error && data === true;
    }

    async function bukaPanel() {
        $("box-kunci-admin").style.display = "none";
        $("panel-verifikasi-admin").style.display = "block";
        const { data } = await db.from("point_settings").select("kategori, poin");
        bobot = Object.fromEntries((data || []).map((r) => [r.kategori, r.poin]));
        await muatPanel();
    }

    async function muatPanel() {
        const { data: pending, error: e1 } = await db
            .from("submissions")
            .select("id, tanggal, lokasi, jam, keterangan, members(nama)")
            .eq("status", "pending")
            .order("created_at");

        if (e1) {
            $("daftar-pending-admin").innerHTML = "<p>bentar ya</p>";
        } else if (pending.length === 0) {
            $("daftar-pending-admin").innerHTML = "<p>Puji Tuhan kosong</p>";
        } else {
            $("daftar-pending-admin").innerHTML = pending.map((item) => `
                <div class="item-riwayat item-admin">
                    <p><strong>${esc(item.members?.nama)}</strong></p>
                    <p>Tanggal: <strong>${esc(item.tanggal)}</strong> — Jam: <strong>${esc(item.jam)}</strong></p>
                    <p>Lokasi: ${esc(item.lokasi)}</p>
                    <p>Keterangan: <strong>${esc(item.keterangan)}</strong></p>
                    <div class="kontrol-acc">
                        <label for="kat-${item.id}">Kategori poin:</label>
                        <select id="kat-${item.id}">
                            ${Object.entries(bobot).map(([k, p]) =>
                                `<option value="${esc(k)}"${k === item.keterangan ? " selected" : ""}>${esc(k)} (${teksPoin(p)})</option>`).join("")}
                        </select>
                        <button type="button" class="btn-acc" data-id="${item.id}">Setujui</button>
                        <button type="button" class="btn-tolak" data-id="${item.id}">Tolak</button>
                    </div>
                </div>`).join("");
        }

        const { data: selesai } = await db
            .from("submissions")
            .select("tanggal, jam, lokasi, keterangan, status, kategori, poin, members(nama)")
            .neq("status", "pending")
            .order("verified_at", { ascending: false })
            .limit(100);

        $("daftar-riwayat-admin").innerHTML = !selesai || selesai.length === 0
            ? "<p>Belum ada laporan yang diproses pengurus</p>"
            : selesai.map((item) => `
                <div class="item-riwayat">
                    <p><strong>${esc(item.members?.nama)}</strong> — ${esc(item.tanggal)} (${esc(item.jam)})</p>
                    <p>Lokasi: ${esc(item.lokasi)} | Keterangan: ${esc(item.keterangan)}</p>
                    <p>Status: <strong>${esc(item.status)}</strong>${item.kategori ? " | " + esc(item.kategori) : ""} | Poin: <strong>${teksPoin(item.poin ?? 0)} pts</strong></p>
                </div>`).join("");
    }

    async function proses(id, status) {
        let ubah;
        if (status === "disetujui") {
            const kategori = $("kat-" + id).value;
            ubah = { status, kategori, poin: bobot[kategori] };
        } else {
            ubah = { status, kategori: null, poin: 0 };
        }
        ubah.verified_at = new Date().toISOString();

        const { error } = await db.from("submissions").update(ubah).eq("id", id).eq("status", "pending");
        if (error) alert("Gagal menyimpan keputusan. Coba lagi.");
        await muatPanel();
    }

    $("daftar-pending-admin").addEventListener("click", function (event) {
        const tombol = event.target.closest("button[data-id]");
        if (!tombol) return;
        const id = Number(tombol.getAttribute("data-id"));
        proses(id, tombol.classList.contains("btn-acc") ? "disetujui" : "ditolak");
    });

    $("form-kunci-admin").addEventListener("submit", async function (event) {
        event.preventDefault();
        $("pesankunciadmin").textContent = "Memeriksa...";

        const { error } = await db.auth.signInWithPassword({
            email: $("emailadmin").value.trim(),
            password: $("kodeadmin").value
        });
        if (error) {
            $("pesankunciadmin").textContent = "hmmm";
            return;
        }
        if (!(await adalahAdmin())) {
            await db.auth.signOut();
            $("pesankunciadmin").textContent = "hmmm";
            return;
        }
        $("pesankunciadmin").textContent = "";
        $("kodeadmin").value = "";
        bukaPanel();
    });

    $("btn-keluar-admin").addEventListener("click", async function () {
        await db.auth.signOut();
        $("panel-verifikasi-admin").style.display = "none";
        $("box-kunci-admin").style.display = "block";
    });

    $("btn-reset-leaderboard").addEventListener("click", async function () {
        const pesan = $("pesan-reset-admin");
        const sandi = $("password-reset-leaderboard").value;

        if (!sandi) {
            pesan.textContent = "hayo";
            return;
        }
        if (!confirm("Yakin? semua absen & poin bakal kereset PERMANEN & gabisa dibalikin loh ya")) return;

        const { error } = await db.rpc("reset_leaderboard", { kata_sandi: sandi });
        $("password-reset-leaderboard").value = "";

        if (error) {
            pesan.textContent = /salah/i.test(error.message)
                ? "hmmm"
                : "bentar";
            return;
        }
        pesan.textContent = "donee";
        await muatPanel();
    });

    adalahAdmin().then((ya) => { if (ya) bukaPanel(); });
}

// ===== 5. TOMBOL KELUAR ANGGOTA =====
if ($("btnkeluar")) {
    $("btnkeluar").addEventListener("click", function () {
        hapus("anggotaId");
        hapus("anggotaNama");
        window.location.href = "index.html";
    });
}
