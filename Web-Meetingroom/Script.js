// ========== CONFIG: Google Sheet ==========

// ID ของ Spreadsheet (1 ไฟล์ที่มีหลายชีต)
const SPREADSHEET_ID = '1SZvJyF658_l4lTSxqGHBhfLkNhkxbRWE5jCeQ5bUt9I';

// ชีตที่ใช้เก็บ log สำหรับ calendar (ตัวเดียวกับที่ n8n ใช้)
const LOG_SHEET_NAME = 'Log_Meeting room';

// mapping หัวคอลัมน์ในชีต log (ต้องสะกดตรงกับชีต)
const LOG_COLS = {
  status:     'status',
  office:     'office',
  date:       'date',
  start:      'start',
  end:        'end',
  startIso:   'startISO',
  endIso:     'endISO',
  title:      'title',
  room:       'room',
  email:      'email',
  department: 'department',
};

// timezone ใช้กับการ format เวลา/วันที่
const TIMEZONE = 'Asia/Bangkok';

// Mapping ชื่อตึก -> ชื่อชีตในไฟล์ (ของ "ฟอร์มจอง")
const SHEET_BY_OFFICE = {
  'Office 1': 'Form responses',
  'Office 2': 'Form responses 2',
};

const SHEET_HEADERS = [
  'Meeting Room',
  'Title',
  'Department',
  'Date',
  'Start',
  'End',
  'Email',
  'Office',
  'Submission ID',
];


// ========== CONFIG: n8n Webhooks ==========

const N8N_BASE_URL = 'https://whenever-overrate-identical.ngrok-free.dev';

const N8N_WEBHOOKS = {
  MAIN: '',
  OFFICE1: N8N_BASE_URL + '/webhook/Office-1',
  OFFICE2: N8N_BASE_URL + '/webhook/Office-2',
  LATEST: '',
};

const N8N_FETCH_OPTIONS = {
  method: 'post',
  contentType: 'application/json',
  muteHttpExceptions: true,
};


// ========== ROOM MAP: roomKey -> Office / Room ==========

const ROOMS = {
  O1_R1: {
    building: 'Office 1',
    room: 'Meeting Room 1',
    display: 'Office 1 – Meeting Room 1',
  },
  O1_R2: {
    building: 'Office 1',
    room: 'Meeting Room 2',
    display: 'Office 1 – Meeting Room 2',
  },
  O2_R1: {
    building: 'Office 2',
    room: 'Meeting Room 1',
    display: 'Office 2 – Meeting Room 1',
  },
  O2_R2: {
    building: 'Office 2',
    room: 'Meeting Room 2',
    display: 'Office 2 – Meeting Room 2',
  },
};


// ========== helper: normalize office ==========

function normalizeOfficeName_(officeRaw) {
  var raw = String(officeRaw || '').trim();
  var t = raw.toLowerCase();

  if (
    t === 'office 1' ||
    t === 'office1' ||
    t === 'office-1' ||
    t === 'old office' ||
    t === 'old'
  ) {
    return 'Office 1';
  }

  if (
    t === 'office 2' ||
    t === 'office2' ||
    t === 'office-2' ||
    t === 'new office' ||
    t === 'new' ||
    t === 'office'
  ) {
    return 'Office 2';
  }

  return raw;
}


// ========== helper: หาชื่อตึกจาก roomKey / officeId / officeName ==========

function resolveOfficeName(data, roomKey, info) {
  if (info && info.building) {
    return normalizeOfficeName_(info.building);
  }

  if (roomKey) {
    if (/^O1_/i.test(roomKey)) return 'Office 1';
    if (/^O2_/i.test(roomKey)) return 'Office 2';
  }

  var officeId = (data.officeId || '').toString().trim();
  var officeRaw = normalizeOfficeName_(data.office || '');

  if (officeId === '1' || officeRaw === 'Office 1') {
    return 'Office 1';
  }
  if (officeId === '2' || officeRaw === 'Office 2') {
    return 'Office 2';
  }

  return '';
}


// ========== 1) หน้าเว็บ (doGet) ==========

function doGet(e) {
  var template = HtmlService.createTemplateFromFile('index');

  var meetingsData = {};
  try {
    meetingsData = buildMeetingsByOffice();
  } catch (err) {
    Logger.log('buildMeetingsByOffice error: ' + err);
    meetingsData = {};
  }

  template.meetingsJson = JSON.stringify(meetingsData);

  return template
    .evaluate()
    .setTitle('Meeting Room Booking')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}


// ========== 2) สร้าง Submission ID ==========

function generateSubmissionId() {
  var ts = Date.now().toString();
  var rand = Math.floor(Math.random() * 1000000)
    .toString()
    .padStart(6, '0');
  return ts + rand;
}


// ========== 3) เขียนลง Google Sheet (ฟอร์มจอง) ==========

function getSheetForOffice(officeName) {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID);

  var normalizedOffice = normalizeOfficeName_(officeName);
  var sheetName = SHEET_BY_OFFICE[normalizedOffice];

  if (!sheetName) {
    throw new Error('No sheet mapping for office: ' + normalizedOffice);
  }

  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }

  if (sheet.getLastRow() === 0) {
    sheet.appendRow(SHEET_HEADERS);
  }

  return sheet;
}

function appendBookingToSheet(booking) {
  Logger.log('appendBookingToSheet -> ' + JSON.stringify(booking));

  var normalizedOffice = normalizeOfficeName_(booking.office);
  var sheet = getSheetForOffice(normalizedOffice);

  var row = [
    booking.meetingRoom || '',
    booking.title || '',
    booking.department || '',
    booking.date || '',
    booking.start || '',
    booking.end || '',
    booking.email || '',
    normalizedOffice,
    booking.submissionId || '',
  ];

  sheet.appendRow(row);
}


// ========== 4) ส่งข้อมูลไป n8n ==========

function sendBookingToN8n(payload, officeName) {
  var urls = [];
  var officeNorm = normalizeOfficeName_(officeName);

  if (officeNorm === 'Office 1' && N8N_WEBHOOKS.OFFICE1) {
    urls.push(N8N_WEBHOOKS.OFFICE1);
  }
  if (officeNorm === 'Office 2' && N8N_WEBHOOKS.OFFICE2) {
    urls.push(N8N_WEBHOOKS.OFFICE2);
  }

  if (N8N_WEBHOOKS.LATEST) {
    urls.push(N8N_WEBHOOKS.LATEST);
  }

  if (urls.length === 0) {
    Logger.log('No n8n webhook URL configured for office: ' + (officeNorm || 'undefined'));
    return;
  }

  urls.forEach(function (url) {
    try {
      Logger.log('Calling n8n webhook [' + officeNorm + ']: ' + url);

      var res = UrlFetchApp.fetch(
        url,
        Object.assign({}, N8N_FETCH_OPTIONS, {
          payload: JSON.stringify(payload),
        })
      );

      Logger.log('n8n [' + url + '] status: ' + res.getResponseCode());
      Logger.log('n8n [' + url + '] body: ' + res.getContentText());
    } catch (err) {
      Logger.log('Error sending to n8n: ' + url + ' -> ' + err);
    }
  });
}


// ========== 5) ฟังก์ชันหลักสำหรับสร้าง Booking ==========

function createBooking(data) {
  data = data || {};

  Logger.log('createBooking raw data: ' + JSON.stringify(data));

  var roomKey = (data.roomKey || data.room || 'O1_R1').toString().trim();
  var info = ROOMS[roomKey] || {
    building: '',
    room: '',
    display: roomKey,
  };

  var officeName = normalizeOfficeName_(resolveOfficeName(data, roomKey, info));
  var startTime = data.start || data.startTime || data.start_time || '';
  var endTime   = data.end   || data.endTime   || data.end_time   || '';

  var submissionId = generateSubmissionId();

  Logger.log('Resolved roomKey=' + roomKey + ', officeName=' + officeName);

  var bookingForSheet = {
    meetingRoom: info.room || roomKey,
    title:       data.title      || '',
    department:  data.department || '',
    date:        data.date       || '',
    start:       startTime,
    end:         endTime,
    email:       data.email      || '',
    office:      officeName,
    submissionId: submissionId,
  };

  var payloadForN8n = {
    roomKey:      roomKey,
    room:         info.room,
    office:       officeName,
    display:      info.display,
    title:        bookingForSheet.title,
    department:   bookingForSheet.department,
    date:         bookingForSheet.date,
    start:        bookingForSheet.start,
    end:          bookingForSheet.end,
    email:        bookingForSheet.email,
    submissionId: bookingForSheet.submissionId,
    createdAt:    new Date().toISOString(),
  };

  try {
    appendBookingToSheet(bookingForSheet);
  } catch (err) {
    Logger.log('Error writing to sheet: ' + err);
  }

  sendBookingToN8n(payloadForN8n, officeName);

  return {
    ok: true,
    submissionId: submissionId,
    office: officeName,
    room: info.room,
  };
}


// ========== 6) doPost: รับ JSON / form แล้วเรียก createBooking ==========

function doPost(e) {
  var data = {};
  try {
    if (e && e.postData && e.postData.contents) {
      var ctype = e.postData.type || '';
      if (ctype.indexOf('application/json') !== -1) {
        data = JSON.parse(e.postData.contents);
      } else {
        data = e.parameter || {};
      }
    } else {
      data = (e && e.parameter) || {};
    }
  } catch (err) {
    Logger.log('doPost parse error: ' + err);
    data = (e && e.parameter) || {};
  }

  var result;
  try {
    result = createBooking(data);
  } catch (err2) {
    Logger.log('createBooking error: ' + err2);
    result = { ok: false, error: String(err2) };
  }

  return ContentService
    .createTextOutput(JSON.stringify(result))
    .setMimeType(ContentService.MimeType.JSON);
}


// ========== 7) include() สำหรับ include HTML fragment ==========

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}


// ======================================================================
// ========== 8) Calendar: buildMeetingsByOffice ========================
// ======================================================================

function buildMeetingsByOffice() {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  var sh = ss.getSheetByName(LOG_SHEET_NAME);
  if (!sh) {
    throw new Error('ไม่พบชีต log: ' + LOG_SHEET_NAME);
  }

  var range  = sh.getDataRange();
  var values = range.getDisplayValues();
  if (values.length < 2) {
    return { 'Office 2': {} };
  }

  var headerRow = values[0];
  var rows      = values.slice(1);

  var colIndex = {};
  headerRow.forEach(function (h, i) {
    var key = String(h || '').trim();
    if (key) colIndex[key] = i;
  });

  function idx(name) {
    var colName = LOG_COLS[name];
    return colName && colIndex.hasOwnProperty(colName) ? colIndex[colName] : -1;
  }

  var statusIdx   = idx('status');
  var officeIdx   = idx('office');
  var dateIdx     = idx('date');
  var startIdx    = idx('start');
  var endIdx      = idx('end');
  var startIsoIdx = idx('startIso');
  var endIsoIdx   = idx('endIso');
  var titleIdx    = idx('title');
  var roomIdx     = idx('room');
  var emailIdx    = idx('email');
  var deptIdx     = idx('department');

  var meetingsByOffice = {};
  var idCounter = 1;

  rows.forEach(function (row) {
    if (!row || row.length === 0) return;

    if (statusIdx < 0) return;
    var statusRaw = String(row[statusIdx] || '').trim().toUpperCase();
    if (statusRaw !== 'CONFIRMED') return;

    var officeRaw = officeIdx >= 0
      ? String(row[officeIdx] || 'Office 2').trim()
      : 'Office 2';

    var office = normalizeOfficeName_(officeRaw);

    var dateCell     = dateIdx     >= 0 ? row[dateIdx]     : '';
    var startIsoCell = startIsoIdx >= 0 ? row[startIsoIdx] : '';
    var dateKey = getDateKeyForCalendar(dateCell, startIsoCell);
    if (!dateKey) return;

    var startCell  = startIdx  >= 0 ? row[startIdx]  : '';
    var endCell    = endIdx    >= 0 ? row[endIdx]    : '';
    var endIsoCell = endIsoIdx >= 0 ? row[endIsoIdx] : '';

    var startLabel =
      startCell    ? formatTimeForCalendar(startCell) :
      startIsoCell ? formatTimeForCalendar(startIsoCell) : '';

    var endLabel =
      endCell      ? formatTimeForCalendar(endCell) :
      endIsoCell   ? formatTimeForCalendar(endIsoCell) : '';

    var timeLabel = (startLabel || endLabel)
      ? (startLabel + (endLabel ? ' - ' + endLabel : '')).trim()
      : '';

    var roomName = roomIdx >= 0 ? (row[roomIdx] || 'Meeting Room') : 'Meeting Room';
    var color = 'indigo';
    if (/\b2\b/.test(String(roomName))) color = 'purple';

    var bookedBy   = emailIdx >= 0 ? (row[emailIdx] || '') : '';
    var department = deptIdx  >= 0 ? (row[deptIdx]  || '') : '';
    var title      = titleIdx >= 0 ? (row[titleIdx] || '-') : '-';

    var meeting = {
      id:         idCounter++,
      room:       roomName,
      title:      title,
      time:       timeLabel,
      bookedBy:   bookedBy,
      department: department,
      color:      color,
      dateKey:    dateKey,
    };

    if (!meetingsByOffice[office]) meetingsByOffice[office] = {};
    if (!meetingsByOffice[office][dateKey]) meetingsByOffice[office][dateKey] = [];
    meetingsByOffice[office][dateKey].push(meeting);
  });

  if (Object.keys(meetingsByOffice).length === 0) {
    meetingsByOffice['Office 2'] = {};
  }

  return meetingsByOffice;
}

function getDateKeyForCalendar(primaryCell, fallbackCell) {
  function tryCell(cell) {
    var text = String(cell || '').trim();
    if (!text) return '';

    var m = text.match(/^(\d{4}-\d{2}-\d{2})/);
    if (m) return m[1];

    var d = new Date(text);
    if (!isNaN(d.getTime())) {
      return Utilities.formatDate(d, TIMEZONE, 'yyyy-MM-dd');
    }
    return '';
  }

  return tryCell(primaryCell) || tryCell(fallbackCell);
}

function formatTimeForCalendar(cell) {
  var text = String(cell || '').trim();
  if (!text) return '';

  var m = text.match(/(\d{1,2}):(\d{2})/);
  if (m) {
    var hh = m[1];
    var mm = m[2];
    return hh.padStart(2, '0') + ':' + mm;
  }

  var d = new Date(text);
  if (!isNaN(d.getTime())) {
    return Utilities.formatDate(d, TIMEZONE, 'HH:mm');
  }

  return text;
}


// ======================================================================
// ========== 9) ฟังก์ชันสำหรับ Month View ==============================
// ======================================================================

function normalizeOfficeForCalendar_(officeRaw) {
  return normalizeOfficeName_(officeRaw);
}

function getBookingsByMonth(year, month) {
  year = Number(year);
  month = Number(month);
  if (!year || !month) {
    return [];
  }

  var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  var sh = ss.getSheetByName(LOG_SHEET_NAME);
  if (!sh) {
    Logger.log('ไม่พบชีต log: ' + LOG_SHEET_NAME);
    return [];
  }

  var range  = sh.getDataRange();
  var values = range.getDisplayValues();
  if (values.length < 2) {
    return [];
  }

  var headerRow = values[0];
  var rows      = values.slice(1);

  var colIndex = {};
  headerRow.forEach(function (h, i) {
    var key = String(h || '').trim();
    if (key) colIndex[key] = i;
  });

  function idx(name) {
    var colName = LOG_COLS[name];
    return colName && colIndex.hasOwnProperty(colName) ? colIndex[colName] : -1;
  }

  var statusIdx   = idx('status');
  var officeIdx   = idx('office');
  var dateIdx     = idx('date');
  var startIdx    = idx('start');
  var endIdx      = idx('end');
  var startIsoIdx = idx('startIso');
  var endIsoIdx   = idx('endIso');
  var titleIdx    = idx('title');
  var roomIdx     = idx('room');
  var emailIdx    = idx('email');
  var deptIdx     = idx('department');

  var result = [];

  rows.forEach(function (row) {
    if (!row || row.length === 0) return;

    if (statusIdx < 0) return;
    var statusRaw = String(row[statusIdx] || '').trim().toUpperCase();
    if (statusRaw !== 'CONFIRMED') return;

    var dateCell     = dateIdx     >= 0 ? row[dateIdx]     : '';
    var startIsoCell = startIsoIdx >= 0 ? row[startIsoIdx] : '';
    var dateKey = getDateKeyForCalendar(dateCell, startIsoCell);
    if (!dateKey) return;

    var parts = dateKey.split('-');
    if (parts.length !== 3) return;
    var y = Number(parts[0]);
    var m = Number(parts[1]);
    if (y !== year || m !== month) return;

    var startCell  = startIdx  >= 0 ? row[startIdx]  : '';
    var endCell    = endIdx    >= 0 ? row[endIdx]    : '';
    var endIsoCell = endIsoIdx >= 0 ? row[endIsoIdx] : '';

    var startLabel =
      startCell    ? formatTimeForCalendar(startCell) :
      startIsoCell ? formatTimeForCalendar(startIsoCell) : '';

    var endLabel =
      endCell      ? formatTimeForCalendar(endCell) :
      endIsoCell   ? formatTimeForCalendar(endIsoCell) : '';

    var officeRaw = officeIdx >= 0 ? row[officeIdx] : '';
    var office    = normalizeOfficeForCalendar_(officeRaw);

    var room      = roomIdx   >= 0 ? (row[roomIdx]   || '') : '';
    var title     = titleIdx  >= 0 ? (row[titleIdx]  || '') : '';
    var email     = emailIdx  >= 0 ? (row[emailIdx]  || '') : '';
    var dept      = deptIdx   >= 0 ? (row[deptIdx]   || '') : '';

    result.push({
      date:       dateKey,
      office:     office,
      room:       String(room || ''),
      title:      String(title || ''),
      department: String(dept || ''),
      email:      String(email || ''),
      start:      startLabel,
      end:        endLabel,
    });
  });

  return result;
}


// ======================================================================
// ========== 10) Debug helper ===========================================
// ======================================================================

function debugBookingsCurrentMonth_() {
  var now = new Date();
  var y = now.getFullYear();
  var m = now.getMonth() + 1;
  var data = getBookingsByMonth(y, m);
  Logger.log(JSON.stringify(data, null, 2));
}

function debugBookings_2025_11() {
  var data = getBookingsByMonth(2025, 11);
  Logger.log(JSON.stringify(data, null, 2));
}