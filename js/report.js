/* ============================================================
 * PenyuGuard, report.js
 * Formulir pelaporan publik (wajib login via body[data-require]).
 * Laporan baru berstatus "Menunggu Verifikasi", tidak langsung
 * tampil di peta/statistik publik sebelum Disetujui.
 * ============================================================ */
document.addEventListener('DOMContentLoaded', async () => {
  await PGAuth.ready;

  var U = PG.util;
  var form = document.getElementById('report-form');
  var formCard = document.getElementById('report-form-card');
  var successCard = document.getElementById('report-success');
  if (!form) return;

  var photo = { dataUrl: '', name: '', size: 0 };
  var submitting = false;

  /* ---------- Prefill dari akun ---------- */
  var u = PGAuth.user;
  var inName = document.getElementById('r-name');
  var inEmail = document.getElementById('r-email');
  if (u) {
    if (inName) inName.value = u.full_name || '';
    if (inEmail) inEmail.value = u.email || '';
  }

  /* ---------- Isi select ---------- */
  var selType = document.getElementById('r-type');
  var selCondition = document.getElementById('r-condition');
  if (selType) selType.innerHTML = PG.optionHtml(PG.INCIDENT_TYPES, '', 'Pilih jenis kejadian');
  if (selCondition) selCondition.innerHTML = PG.optionHtml(PG.CONDITIONS, '', 'Pilih kondisi penyu');

  /* ---------- Default waktu kejadian = sekarang ---------- */
  function nowLocalValue() {
    var d = new Date();
    var pad = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
      'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  var inDatetime = document.getElementById('r-datetime');
  if (inDatetime && !inDatetime.value) inDatetime.value = nowLocalValue();

  /* ---------- Geolokasi ---------- */
  var btnGeo = document.getElementById('btn-geo');
  if (btnGeo) {
    btnGeo.addEventListener('click', function () {
      if (!navigator.geolocation) {
        PG.toast('Peramban ini tidak mendukung akses lokasi. Masukkan koordinat secara manual.', 'warn');
        return;
      }
      PG.toast('Mengambil lokasi perangkat…', 'info');
      navigator.geolocation.getCurrentPosition(function (pos) {
        var lat = document.getElementById('r-lat');
        var lng = document.getElementById('r-lng');
        if (lat) lat.value = Number(pos.coords.latitude).toFixed(6);
        if (lng) lng.value = Number(pos.coords.longitude).toFixed(6);
        PG.toast('Lokasi perangkat berhasil dicatat.', 'success');
      }, function (err) {
        var msg = err && err.code === 1
          ? 'Akses lokasi tidak diizinkan. Masukkan koordinat secara manual.'
          : 'Lokasi tidak dapat diambil. Masukkan koordinat secara manual.';
        PG.toast(msg, 'warn');
      }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
    });
  }

  /* ---------- Foto dokumentasi ---------- */
  var photoInput = document.getElementById('photo-input');
  var photoDrop = document.getElementById('photo-drop');
  var photoError = document.getElementById('photo-error');
  var photoPreview = document.getElementById('photo-preview');
  var photoImg = document.getElementById('photo-img');
  var photoMeta = document.getElementById('photo-meta');
  var photoUploadMode = document.getElementById('photo-mode-upload');
  var photoCameraMode = document.getElementById('photo-mode-camera');
  var photoCamera = document.getElementById('photo-camera');
  var photoCameraVideo = document.getElementById('photo-camera-video');
  var photoCameraStream = null;

  function stopPhotoCamera() {
    if (photoCameraStream) {
      photoCameraStream.getTracks().forEach(function (track) { track.stop(); });
      photoCameraStream = null;
    }
    if (photoCameraVideo) photoCameraVideo.srcObject = null;
    if (photoCamera) photoCamera.hidden = true;
  }
  function setPhotoMode(mode) {
    if (photoUploadMode) photoUploadMode.classList.toggle('active', mode === 'upload');
    if (photoCameraMode) photoCameraMode.classList.toggle('active', mode === 'camera');
    if (photoDrop) photoDrop.hidden = mode !== 'upload';
    if (photoCamera) photoCamera.hidden = mode !== 'camera';
  }

  function setPhotoError(msg) {
    if (photoError) { photoError.textContent = msg || ''; photoError.classList.toggle('show', !!msg); }
  }
  function clearPhoto() {
    stopPhotoCamera();
    photo.dataUrl = ''; photo.name = ''; photo.size = 0;
    if (photoPreview) photoPreview.hidden = true;
    if (photoInput) photoInput.value = '';
    setPhotoMode('upload');
    setPhotoError('');
  }
  function loadPhoto(file) {
    var okTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!file) return;
    if (okTypes.indexOf(file.type) === -1) {
      setPhotoError('Format tidak didukung. Gunakan foto JPG, PNG, atau WebP.');
      PG.toast('Format foto tidak didukung.', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setPhotoError('Ukuran foto melebihi 5 MB. Kompres foto terlebih dahulu.');
      PG.toast('Ukuran foto melebihi 5 MB.', 'error');
      return;
    }
    U.readFile(file).then(function (dataUrl) {
      photo.dataUrl = dataUrl;
      photo.name = file.name || 'foto.jpg';
      photo.size = file.size || 0;
      if (photoImg) photoImg.src = dataUrl;
      if (photoPreview) photoPreview.hidden = false;
      stopPhotoCamera();
      if (photoDrop) photoDrop.hidden = true;
      var kb = photo.size < 1024 * 1024 ? (photo.size / 1024).toFixed(1) + ' KB' : (photo.size / (1024 * 1024)).toFixed(2) + ' MB';
      if (photoMeta) photoMeta.textContent = photo.name + ' • ' + kb;
      setPhotoError('');
    }).catch(function () {
      setPhotoError('Gagal membaca berkas. Coba berkas lain.');
    });
  }
  if (photoUploadMode) photoUploadMode.addEventListener('click', function () {
    clearPhoto();
    setPhotoMode('upload');
  });
  if (photoCameraMode) photoCameraMode.addEventListener('click', async function () {
    clearPhoto();
    setPhotoMode('camera');
    setPhotoError('');
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('Kamera tidak didukung peramban ini.');
      photoCameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      if (photoCameraVideo) {
        photoCameraVideo.srcObject = photoCameraStream;
        await photoCameraVideo.play();
      }
    } catch (err) {
      stopPhotoCamera();
      setPhotoMode('upload');
      setPhotoError('Kamera tidak dapat dibuka. Periksa izin peramban atau pilih berkas foto.');
    }
  });
  var photoCapture = document.getElementById('photo-camera-capture');
  if (photoCapture) photoCapture.addEventListener('click', function () {
    if (!photoCameraVideo || !photoCameraVideo.videoWidth) {
      setPhotoError('Kamera belum siap. Tunggu gambar kamera muncul, lalu coba lagi.');
      return;
    }
    var canvas = document.createElement('canvas');
    canvas.width = photoCameraVideo.videoWidth;
    canvas.height = photoCameraVideo.videoHeight;
    canvas.getContext('2d').drawImage(photoCameraVideo, 0, 0);
    canvas.toBlob(function (blob) {
      if (!blob) {
        setPhotoError('Foto kamera gagal diproses. Coba ambil ulang.');
        return;
      }
      var file = new File([blob], 'foto-penyu-' + Date.now() + '.jpg', { type: 'image/jpeg' });
      loadPhoto(file);
    }, 'image/jpeg', 0.92);
  });
  var photoCameraClose = document.getElementById('photo-camera-close');
  if (photoCameraClose) photoCameraClose.addEventListener('click', function () {
    stopPhotoCamera();
    setPhotoMode('upload');
    setPhotoError('');
  });
  if (photoInput) photoInput.addEventListener('change', function () { loadPhoto(photoInput.files && photoInput.files[0]); });
  if (photoDrop) {
    ['dragenter', 'dragover'].forEach(function (ev) {
      photoDrop.addEventListener(ev, function (e) { e.preventDefault(); photoDrop.classList.add('dragover'); });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      photoDrop.addEventListener(ev, function (e) { e.preventDefault(); photoDrop.classList.remove('dragover'); });
    });
    photoDrop.addEventListener('drop', function (e) {
      var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) loadPhoto(f);
    });
  }
  var photoRemove = document.getElementById('photo-remove');
  if (photoRemove) photoRemove.addEventListener('click', clearPhoto);

  /* ---------- Validasi ---------- */
  function markError(inputEl, msg) {
    PG.showFieldError(inputEl, msg);
    return inputEl;
  }

  function validate() {
    PG.clearFieldErrors(form);
    var invalid = [];

    var dt = document.getElementById('r-datetime');
    if (!dt.value || isNaN(new Date(dt.value).getTime())) {
      invalid.push(markError(dt, 'Tanggal & waktu kejadian wajib diisi dengan benar.'));
    }

    var loc = document.getElementById('r-location');
    if (!loc.value.trim()) {
      invalid.push(markError(loc, 'Masukkan lokasi kejadian.'));
    }

    var lat = document.getElementById('r-lat');
    var latV = lat.value.trim();
    if (latV === '' || isNaN(Number(latV))) {
      invalid.push(markError(lat, 'Lintang wajib diisi dengan angka.'));
    } else if (Number(latV) < -90 || Number(latV) > 90) {
      invalid.push(markError(lat, 'Lintang harus berada pada rentang −90 hingga 90.'));
    }

    var lng = document.getElementById('r-lng');
    var lngV = lng.value.trim();
    if (lngV === '' || isNaN(Number(lngV))) {
      invalid.push(markError(lng, 'Bujur wajib diisi dengan angka.'));
    } else if (Number(lngV) < -180 || Number(lngV) > 180) {
      invalid.push(markError(lng, 'Bujur harus berada pada rentang −180 hingga 180.'));
    }

    var type = document.getElementById('r-type');
    if (!type.value) {
      invalid.push(markError(type, 'Pilih jenis kejadian sebelum mengirim laporan.'));
    }

    var cond = document.getElementById('r-condition');
    if (!cond.value) {
      invalid.push(markError(cond, 'Pilih kondisi penyu sebelum mengirim laporan.'));
    }

    var desc = document.getElementById('r-desc');
    if (desc.value.trim().length < 20) {
      invalid.push(markError(desc, 'Deskripsi minimal 20 karakter agar petugas dapat memahami kejadian.'));
    }

    return invalid;
  }

  /* ---------- Submit ---------- */
  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    if (submitting) return;
    if (!PGAuth.user) {
      PG.toast('Sesi Anda telah berakhir. Masuk kembali untuk mengirim laporan.', 'warn');
      return;
    }
    var invalid = validate();
    if (invalid.length) {
      PG.toast('Periksa kolom yang ditandai, lalu kirim kembali.', 'error');
      invalid[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    submitting = true;
    var btnSubmit = document.getElementById('btn-submit');
    if (btnSubmit) {
      btnSubmit.disabled = true;
      btnSubmit.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Mengirim…';
    }

    try {
      var thumb = photo.dataUrl ? await U.downscaleImage(photo.dataUrl, 900, 0.8) : '';
      if (thumb && PGConfig.isConfigured) thumb = await PGStore.uploadDataUrl(thumb, 'laporan-penyu.jpg', 'reports/' + PGAuth.user.id);
      var dtValue = document.getElementById('r-datetime').value;
      var dtISO = new Date(dtValue).toISOString();
      var speciesVal = document.getElementById('r-species').value;

      var saved = await PGStore.insert('public_reports', {
        user_id: PGAuth.user.id,
        user_name: PGAuth.user.full_name,
        email: PGAuth.user.email,
        incident_type: document.getElementById('r-type').value,
        species: speciesVal === 'Tidak diketahui' ? null : speciesVal,
        condition: document.getElementById('r-condition').value,
        location_name: document.getElementById('r-location').value.trim(),
        lat: Number(document.getElementById('r-lat').value),
        lng: Number(document.getElementById('r-lng').value),
        incident_datetime: dtISO,
        description: document.getElementById('r-desc').value.trim(),
        photo: thumb,
        status: 'Menunggu Verifikasi',
        operator_note: '',
        verified_by: '',
        verified_at: null
      });

      showSuccess(saved);
    } catch (err) {
      console.warn('[PenyuGuard] Gagal mengirim laporan:', err);
      PG.toast('Laporan belum berhasil dikirim: ' + (err && err.message ? err.message : 'Terjadi kendala yang belum dikenali.'), 'error');
    } finally {
      submitting = false;
      if (btnSubmit) {
        btnSubmit.disabled = false;
        btnSubmit.innerHTML = '<i class="fa-solid fa-paper-plane"></i> Kirim Laporan';
      }
    }
  });

  /* ---------- Layar sukses ---------- */
  function showSuccess(saved) {
    var noEl = document.getElementById('success-report-no');
    if (noEl) noEl.textContent = (saved && saved.report_no) || 'Tidak tersedia';
    var summary = document.getElementById('success-summary');
    if (summary) {
      var rows = [
        ['Jenis Kejadian', document.getElementById('r-type').value],
        ['Spesies', (document.getElementById('r-species').value === 'Tidak diketahui') ? 'Tidak diketahui' : document.getElementById('r-species').value],
        ['Kondisi Penyu', document.getElementById('r-condition').value],
        ['Lokasi', document.getElementById('r-location').value.trim() +
          ' (' + Number(document.getElementById('r-lat').value).toFixed(4) + ', ' +
          Number(document.getElementById('r-lng').value).toFixed(4) + ')'],
        ['Waktu Kejadian', U.fmtDateTime(new Date(document.getElementById('r-datetime').value).toISOString())],
        ['Foto Dokumentasi', photo.dataUrl ? 'Terlampir' : 'Tidak ada']
      ];
      summary.innerHTML = '<i class="fa-solid fa-clipboard-check"></i><span style="display:flex;flex-direction:column;gap:4px">' +
        rows.map(function (r) {
          return '<span><strong>' + U.esc(r[0]) + ':</strong> ' + U.esc(r[1]) + '</span>';
        }).join('') + '</span>';
    }
    formCard.hidden = true;
    successCard.hidden = false;
    successCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ---------- Reset / kirim lagi ---------- */
  function resetForm() {
    form.reset();
    clearPhoto();
    if (inName) inName.value = u ? (u.full_name || '') : '';
    if (inEmail) inEmail.value = u ? (u.email || '') : '';
    if (inDatetime) inDatetime.value = nowLocalValue();
    PG.clearFieldErrors(form);
    successCard.hidden = true;
    formCard.hidden = false;
    formCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  var btnAgain = document.getElementById('btn-again');
  if (btnAgain) btnAgain.addEventListener('click', resetForm);
  var btnReset = document.getElementById('btn-reset');
  if (btnReset) btnReset.addEventListener('click', function () {
    resetForm();
    PG.toast('Formulir dibersihkan.', 'info');
  });
});
