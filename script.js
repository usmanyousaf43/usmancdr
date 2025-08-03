let cdrData = [];
let fraudData = [];
let currentPage = 1;
let recordsPerPage = 100;
let currentSortColumn = null;
let currentSortDirection = 'asc';

const loginScreen = document.getElementById('loginScreen');
const dashboard = document.getElementById('dashboard');
const loginForm = document.getElementById('loginForm');
const logoutBtn = document.getElementById('logoutBtn');
const dropZone = document.getElementById('dropZone');
const fileInput = document.getElementById('fileInput');
const fileInfo = document.getElementById('fileInfo');
const processFile = document.getElementById('processFile');
const loadingIndicator = document.getElementById('loadingIndicator');
const downloadSample = document.getElementById('downloadSample');

loginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const username = document.getElementById('username').value;
    const password = document.getElementById('password').value;
    
    if (username === 'admin' && password === 'admin123') {
        showDashboard();
    } else {
        alert('Invalid credentials! Use admin/admin123');
    }
});

logoutBtn.addEventListener('click', () => {
    loginScreen.classList.remove('hidden');
    dashboard.classList.add('hidden');
    resetDashboard();
});

function showDashboard() {
    loginScreen.classList.add('hidden');
    dashboard.classList.remove('hidden');
    dashboard.classList.add('fade-in');
}

function resetDashboard() {
    cdrData = [];
    fraudData = [];
    currentPage = 1;
    hideAllSections();
    document.getElementById('fileInfo').classList.add('hidden');
    document.getElementById('fileName').textContent = '';
    document.getElementById('fileSize').textContent = '';
    fileInput.value = '';
    document.getElementById('clientFilter').innerHTML = '<option value="">All Clients</option>';
}

function hideAllSections() {
    const sections = ['statsSection', 'controlsSection', 'resultsSection'];
    sections.forEach(id => document.getElementById(id).classList.add('hidden'));
}

dropZone.addEventListener('click', () => fileInput.click());
dropZone.addEventListener('dragover', handleDragOver);
dropZone.addEventListener('drop', handleDrop);
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));

fileInput.addEventListener('change', handleFileSelect);

function handleDragOver(e) {
    e.preventDefault();
    dropZone.classList.add('dragover');
}

function handleDrop(e) {
    e.preventDefault();
    dropZone.classList.remove('dragover');
    const files = e.dataTransfer.files;
    if (files.length > 0) {
        handleFileSelect({ target: { files } });
    }
}

function handleFileSelect(e) {
    const file = e.target.files[0];
    if (file) {
        const allowedTypes = [
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'application/vnd.ms-excel',
            'text/csv'
        ];
        
        if (allowedTypes.includes(file.type) || file.name.endsWith('.csv') || file.name.endsWith('.xlsx') || file.name.endsWith('.xls')) {
            displayFileInfo(file);
        } else {
            alert('Please select a valid Excel (.xlsx, .xls) or CSV file.');
        }
    }
}

function displayFileInfo(file) {
    document.getElementById('fileName').textContent = file.name;
    document.getElementById('fileSize').textContent = formatFileSize(file.size);
    fileInfo.classList.remove('hidden');
}

function formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

processFile.addEventListener('click', () => {
    const file = fileInput.files[0];
    if (file) {
        showLoading();
        setTimeout(() => processFileData(file), 500);
    }
});

function showLoading() {
    loadingIndicator.classList.remove('hidden');
    hideAllSections();
}

function hideLoading() {
    loadingIndicator.classList.add('hidden');
}

function processFileData(file) {
    const reader = new FileReader();
    
    reader.onload = (e) => {
        try {
            console.log('Processing file:', file.name);
            if (file.name.endsWith('.csv')) {
                cdrData = parseCSV(e.target.result);
                console.log('Parsed CSV data:', cdrData);
            } else {
                const data = new Uint8Array(e.target.result);
                const workbook = XLSX.read(data, { type: 'array' });
                const sheetName = workbook.SheetNames[0];
                const worksheet = workbook.Sheets[sheetName];
                cdrData = XLSX.utils.sheet_to_json(worksheet);
                console.log('Parsed Excel data:', cdrData);
            }
            
            if (cdrData.length === 0) {
                console.error('No data found in the file');
                alert('No data found in the file. Please ensure it contains valid headers (e.g., Client, From Number, To Number, Duration) and data.');
                hideLoading();
                return;
            }
            
            cdrData = normalizeData(cdrData);
            console.log('Normalized data:', cdrData);
            
            if (cdrData.length === 0) {
                console.error('No valid rows after normalization');
                alert('No valid rows found. Ensure the file contains valid phone numbers (at least 6 digits) for From Number and To Number.');
                hideLoading();
                return;
            }
            
            fraudData = detectFraud(cdrData);
            console.log('Fraud detection results:', fraudData);
            
            populateClientFilter();
            hideLoading();
            showResults();
            
        } catch (error) {
            console.error('Error processing file:', error);
            alert(`Error processing file: ${error.message}. Please check the file format (CSV or Excel) and ensure it contains the required columns.`);
            hideLoading();
        }
    };
    
    if (file.name.endsWith('.csv')) {
        reader.readAsText(file);
    } else {
        reader.readAsArrayBuffer(file);
    }
}

function parseCSV(csvText) {
    const lines = csvText.split(/\r?\n/).filter(line => line.trim() !== '');
    if (lines.length === 0) {
        console.error('CSV is empty');
        return [];
    }

    const data = [];
    const headers = parseCSVLine(lines[0]);
    console.log('CSV Headers:', headers);

    if (headers.length < 4) {
        console.error('Invalid headers in CSV:', headers);
        return [];
    }

    for (let i = 1; i < lines.length; i++) {
        const values = parseCSVLine(lines[i]);
        if (values.length >= headers.length) {
            const row = {};
            headers.forEach((header, index) => {
                row[header] = values[index] || '';
            });
            data.push(row);
        } else {
            console.warn(`Skipping row ${i + 1}: insufficient columns`, values);
        }
    }

    console.log('Parsed CSV rows:', data.length);
    return data;
}

function parseCSVLine(line) {
    const values = [];
    let current = '';
    let inQuotes = false;

    if (!line || line.trim() === '') return [];

    for (let i = 0; i < line.length; i++) {
        const char = line[i];

        if (char === '"') {
            inQuotes = !inQuotes;
        } else if (char === ',' && !inQuotes) {
            values.push(current.trim());
            current = '';
        } else {
            current += char;
        }
    }

    if (current || values.length < headers?.length) {
        values.push(current.trim());
    }

    return values.map(val => val.replace(/^"|"$/g, '').trim());
}

function normalizeData(data) {
    console.log('Normalizing data, input rows:', data.length);
    return data.map((row, index) => {
        const normalized = {};

        const clientFields = ['client', 'Client', 'client_name', 'ClientName'];
        const clientField = Object.keys(row).find(key =>
            clientFields.some(field => key.toLowerCase().includes(field.toLowerCase()))
        ) || 'Client';
        normalized.client = row[clientField] || row[Object.keys(row)[0]] || `Unknown_${index}`;

        const timeFields = ['calltime', 'call_time', 'time', 'Time', 'CallTime'];
        const timeField = Object.keys(row).find(key =>
            timeFields.some(field => key.toLowerCase().includes(field.toLowerCase()))
        ) || 'CallTime';
        normalized.callTime = row[timeField] || '';

        const fromFields = ['fromnumber', 'from_number', 'from', 'From', 'caller', 'Caller', 'cli', 'CLI', 'From Number'];
        const fromField = Object.keys(row).find(key =>
            fromFields.some(field => key.toLowerCase() === field.toLowerCase())
        ) || 'From Number';
        normalized.fromNumber = row[fromField] || row[Object.keys(row)[1]] || '';

        const toFields = ['tonumber', 'to_number', 'to', 'To', 'called', 'Called', 'destination', 'To Number'];
        const toField = Object.keys(row).find(key =>
            toFields.some(field => key.toLowerCase() === field.toLowerCase())
        ) || 'To Number';
        normalized.toNumber = row[toField] || row[Object.keys(row)[2]] || '';

        const durationFields = ['duration', 'Duration', 'call_duration', 'CallDuration'];
        const durationField = Object.keys(row).find(key =>
            durationFields.some(field => key.toLowerCase().includes(field.toLowerCase()))
        ) || 'Duration';
        normalized.duration = row[durationField] || row[Object.keys(row)[3]] || '0';

        normalized.fromNumber = cleanPhoneNumber(normalized.fromNumber);
        normalized.toNumber = cleanPhoneNumber(normalized.toNumber);

        const isValid = normalized.fromNumber && normalized.toNumber && normalized.fromNumber.length >= 6 && normalized.toNumber.length >= 6;
        if (!isValid) {
            console.warn(`Invalid row ${index} filtered out:`, {
                original: row,
                normalized,
                reason: !normalized.fromNumber ? 'Missing fromNumber' :
                        !normalized.toNumber ? 'Missing toNumber' :
                        normalized.fromNumber.length < 6 ? 'fromNumber too short' :
                        'toNumber too short'
            });
        }

        console.log(`Normalized row ${index}:`, normalized);
        return isValid ? normalized : null;
    }).filter(row => row !== null);
}

function cleanPhoneNumber(number) {
    if (!number) return '';
    return number.toString().replace(/[^\d]/g, '');
}

function populateClientFilter() {
    const clientFilter = document.getElementById('clientFilter');
    const clients = [...new Set(cdrData.map(row => row.client))].filter(client => client && !client.startsWith('Unknown_'));
    clientFilter.innerHTML = '<option value="">All Clients</option>';
    clients.forEach(client => {
        const option = document.createElement('option');
        option.value = client;
        option.textContent = client;
        clientFilter.appendChild(option);
    });
    console.log('Populated clients:', clients);
}

function showResults() {
    updateStatistics();
    showAllSections();
    applyFilters();
    setupEventListeners();
}

function showAllSections() {
    const sections = ['statsSection', 'controlsSection', 'resultsSection'];
    sections.forEach(id => {
        const element = document.getElementById(id);
        element.classList.remove('hidden');
        element.classList.add('slide-up');
    });
}

function updateStatistics() {
    const totalRecords = cdrData.length;
    const suspiciousRecords = fraudData.length;
    const uniqueNumbers = new Set([...cdrData.map(r => r.fromNumber), ...cdrData.map(r => r.toNumber)]).size;
    const fraudPercentage = totalRecords > 0 ? ((suspiciousRecords / totalRecords) * 100).toFixed(1) : 0;
    
    document.getElementById('totalRecords').textContent = totalRecords.toLocaleString();
    document.getElementById('suspiciousRecords').textContent = suspiciousRecords.toLocaleString();
    document.getElementById('uniqueNumbers').textContent = uniqueNumbers.toLocaleString();
    document.getElementById('fraudPercentage').textContent = fraudPercentage + '%';
}

function setupEventListeners() {
    document.getElementById('exportBtn').addEventListener('click', exportResults);
    document.getElementById('clearFilters').addEventListener('click', clearFilters);
    
    document.getElementById('fraudType').addEventListener('change', applyFilters);
    document.getElementById('clientFilter').addEventListener('change', applyFilters);
    document.getElementById('searchNumber').addEventListener('input', debounce(applyFilters, 300));
    
    const sortHeaders = document.querySelectorAll('.results-table th[data-sort]');
    sortHeaders.forEach(header => {
        header.addEventListener('click', () => sortTable(header.dataset.sort));
    });
    
    // Attach Previous/Next button listeners
    const prevButton = document.getElementById('resultsPrevPage');
    const nextButton = document.getElementById('resultsNextPage');
    if (prevButton) {
        prevButton.addEventListener('click', () => {
            console.log('Previous button clicked, currentPage:', currentPage);
            changePage(currentPage - 1);
        });
    }
    if (nextButton) {
        nextButton.addEventListener('click', () => {
            console.log('Next button clicked, currentPage:', currentPage);
            changePage(currentPage + 1);
        });
    }

    // Use event delegation for page number buttons
    const pageNumbersContainer = document.getElementById('resultsPageNumbers');
    if (pageNumbersContainer) {
        pageNumbersContainer.addEventListener('click', (e) => {
            if (e.target.classList.contains('page-number')) {
                const page = parseInt(e.target.textContent);
                console.log('Page number clicked:', page);
                changePage(page);
            }
        });
    }
}

function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

function applyFilters() {
    let filteredData = [...fraudData];
    
    const fraudType = document.getElementById('fraudType').value.trim();
    if (fraudType) {
        filteredData = filteredData.filter(item => item.fraudType.toLowerCase() === fraudType.toLowerCase());
    }
    
    const client = document.getElementById('clientFilter').value.trim();
    if (client) {
        filteredData = filteredData.filter(item => item.client.toLowerCase() === client.toLowerCase());
    }
    
    const searchNumber = document.getElementById('searchNumber').value.trim().replace(/[^\d]/g, '').toLowerCase();
    if (searchNumber) {
        filteredData = filteredData.filter(item => 
            item.fromNumber.toLowerCase().includes(searchNumber) || 
            item.toNumber.toLowerCase().includes(searchNumber)
        );
    }
    
    console.log('Applying filters, filteredData length:', filteredData.length);
    renderTable(filteredData);
    renderPagination(filteredData);
}

function clearFilters() {
    document.getElementById('fraudType').value = '';
    document.getElementById('clientFilter').value = '';
    document.getElementById('searchNumber').value = '';
    
    currentPage = 1;
    applyFilters();
}

function sortTable(column) {
    if (currentSortColumn === column) {
        currentSortDirection = currentSortDirection === 'asc' ? 'desc' : 'asc';
    } else {
        currentSortColumn = column;
        currentSortDirection = 'asc';
    }
    
    document.querySelectorAll('.results-table th i').forEach(icon => {
        icon.className = 'fas fa-sort';
    });
    
    const currentHeader = document.querySelector(`th[data-sort="${column}"] i`);
    if (currentHeader) {
        currentHeader.className = currentSortDirection === 'asc' ? 'fas fa-sort-up' : 'fas fa-sort-down';
    }
    
    applyFilters();
}

function renderTable(data) {
    if (currentSortColumn) {
        data.sort((a, b) => {
            let aVal = a[currentSortColumn];
            let bVal = b[currentSortColumn];
            
            if (currentSortColumn === 'duration') {
                aVal = parseInt(aVal) || 0;
                bVal = parseInt(bVal) || 0;
            } else {
                aVal = aVal.toString().toLowerCase();
                bVal = bVal.toString().toLowerCase();
            }
            
            if (currentSortDirection === 'asc') {
                return aVal > bVal ? 1 : -1;
            } else {
                return aVal < bVal ? 1 : -1;
            }
        });
    }
    
    const startIndex = (currentPage - 1) * recordsPerPage;
    const endIndex = startIndex + recordsPerPage;
    const paginatedData = data.slice(startIndex, endIndex);
    
    const tbody = document.getElementById('resultsBody');
    tbody.innerHTML = '';
    
    paginatedData.forEach(item => {
        const row = document.createElement('tr');
        
        const fraudTypeClass = getFraudTypeClass(item.fraudType);
        
        row.innerHTML = `
            <td>${item.client}</td>
            <td>${item.fromNumber}</td>
            <td>${item.toNumber}</td>
            <td>${item.duration}s</td>
            <td><span class="fraud-badge ${fraudTypeClass}">${item.fraudType}</span></td>
            <td><span class="explanation-text">${item.explanation}</span></td>
        `;
        
        tbody.appendChild(row);
    });
    
    document.getElementById('resultsCount').textContent = `${data.length} records found`;
}

function getFraudTypeClass(fraudType) {
    const classMap = {
        'Manipulated Numbers': 'fraud-cli',
        'Series Numbers': 'fraud-series',
        'Duplicate Calls': 'fraud-duplicate',
        'Same From, Multiple To': 'fraud-same-from',
        'Same To, Multiple From': 'fraud-same-to'
    };
    return classMap[fraudType] || 'fraud-cli';
}

function renderPagination(data) {
    const totalPages = Math.ceil(data.length / recordsPerPage);
    const pagination = document.getElementById('resultsPagination');
    
    console.log('Rendering pagination, totalPages:', totalPages, 'currentPage:', currentPage);
    
    if (totalPages <= 1) {
        pagination.classList.add('hidden');
        return;
    }
    
    pagination.classList.remove('hidden');
    
    const prevButton = document.getElementById('resultsPrevPage');
    const nextButton = document.getElementById('resultsNextPage');
    
    prevButton.disabled = currentPage === 1;
    nextButton.disabled = currentPage === totalPages;
    
    const pageNumbers = document.getElementById('resultsPageNumbers');
    pageNumbers.innerHTML = '';
    
    const maxVisiblePages = 5;
    let startPage = Math.max(1, currentPage - Math.floor(maxVisiblePages / 2));
    let endPage = Math.min(totalPages, startPage + maxVisiblePages - 1);
    
    if (endPage - startPage + 1 < maxVisiblePages) {
        startPage = Math.max(1, endPage - maxVisiblePages + 1);
    }
    
    for (let i = startPage; i <= endPage; i++) {
        const pageBtn = document.createElement('button');
        pageBtn.className = `page-number ${i === currentPage ? 'active' : ''}`;
        pageBtn.textContent = i;
        pageNumbers.appendChild(pageBtn);
    }
}

function changePage(page) {
    console.log('Changing to page:', page);
    if (page >= 1 && page <= Math.ceil(fraudData.length / recordsPerPage)) {
        currentPage = page;
        applyFilters();
    }
}

function exportResults() {
    let dataToExport = [...fraudData];
    
    const fraudType = document.getElementById('fraudType').value.trim();
    if (fraudType) {
        dataToExport = dataToExport.filter(item => item.fraudType.toLowerCase() === fraudType.toLowerCase());
    }
    
    const client = document.getElementById('clientFilter').value.trim();
    if (client) {
        dataToExport = dataToExport.filter(item => item.client.toLowerCase() === client.toLowerCase());
    }
    
    const headers = ['Client', 'From Number', 'To Number', 'Duration', 'Fraud Type', 'Explanation'];
    const csvContent = [
        headers.join(','),
        ...dataToExport.map(item => [
            `"${item.client.replace(/"/g, '""')}"`,
            item.fromNumber,
            item.toNumber,
            item.duration,
            `"${item.fraudType.replace(/"/g, '""')}"`,
            `"${item.explanation.replace(/"/g, '""')}"`
        ].join(','))
    ].join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fraud_detection_results_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
}

downloadSample.addEventListener('click', () => {
    const clients = ['Acme Corp', 'Beta Inc', 'Gamma Ltd', 'Delta Co', 'Epsilon LLC'];
    const baseNumbers = ['93745781465', '9876543210', '1111111111'];
    const sampleData = [];

    const startDate = new Date('2025-08-01T00:00:00Z');
    for (let i = 0; i < 101; i++) {
        const client = clients[Math.floor(Math.random() * clients.length)];
        const fromNumber = i < 10 ? `1${baseNumbers[0]}${i.toString().padStart(2, '0')}` : baseNumbers[0] + (i % 10).toString().padStart(2, '0');
        const toNumber = baseNumbers[Math.floor(Math.random() * (baseNumbers.length - 1)) + 1];
        const duration = Math.floor(Math.random() * 200) + 50;
        const callTime = new Date(startDate.getTime() + i * 3600000).toISOString();
        sampleData.push({
            'Client': client,
            'CallTime': callTime,
            'From Number': fromNumber,
            'To Number': toNumber,
            'Duration': duration
        });
    }

    const worksheet = XLSX.utils.json_to_sheet(sampleData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'CDR Data');
    const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([excelBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sample_cdr_data.xlsx';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
});