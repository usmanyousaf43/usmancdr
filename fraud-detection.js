function detectFraud(cdrData) {
    const fraudResults = [];
    
    // 1. Manipulated Numbers Detection
    const manipulatedResults = detectManipulatedNumbers(cdrData);
    fraudResults.push(...manipulatedResults);
    
    // 2. Series Numbers Detection
    const seriesNumbersResults = detectSeriesNumbers(cdrData);
    fraudResults.push(...seriesNumbersResults);
    
    // 3. Duplicate Calls Detection
    const duplicateCallsResults = detectDuplicateCalls(cdrData);
    fraudResults.push(...duplicateCallsResults);
    
    // 4. Same From, Multiple To Detection
    const sameFromMultipleToResults = detectSameFromMultipleTo(cdrData);
    fraudResults.push(...sameFromMultipleToResults);
    
    // 5. Same To, Multiple From Detection
    const sameToMultipleFromResults = detectSameToMultipleFrom(cdrData);
    fraudResults.push(...sameToMultipleFromResults);
    
    console.log('Total fraud results:', fraudResults.length);
    return fraudResults;
}

// 1. Manipulated Numbers Detection
function detectManipulatedNumbers(cdrData) {
    const suspicious = [];
    const baseNumber = '93745781465'; // Reference number for detecting manipulations
    
    cdrData.forEach(record => {
        const fromNumber = record.fromNumber;
        let explanation = '';
        let relatedNumbers = [];
        
        // Check for suspicious patterns
        const manipulationInfo = isSuspiciousCLI(fromNumber, baseNumber);
        if (manipulationInfo.isSuspicious) {
            explanation = manipulationInfo.explanation;
            // Find related numbers (numbers sharing similar patterns)
            relatedNumbers = cdrData
                .filter(r => r.fromNumber !== fromNumber && r.fromNumber.includes(fromNumber.slice(-6)))
                .map(r => r.fromNumber);
            
            suspicious.push({
                ...record,
                fraudType: 'Manipulated Numbers',
                explanation: `${explanation} This number is manipulated and linked with ${relatedNumbers.length} other numbers: ${relatedNumbers.join(', ')}.`
            });
        }
    });
    
    console.log('Manipulated Numbers detected:', suspicious.length);
    return suspicious;
}

function isSuspiciousCLI(number, baseNumber) {
    if (!number || number.length < 6) return { isSuspicious: true, explanation: 'Number is too short or invalid.' };
    
    // Define manipulation patterns
    const manipulationPatterns = [
        {
            test: num => num === `1${baseNumber}`,
            explanation: `The number has "1" added at the start, simulating a different region or carrier.`
        },
        {
            test: num => num === `0${baseNumber}`,
            explanation: `A "0" is added in front, commonly used in national dialing tricks.`
        },
        {
            test: num => num === baseNumber.slice(0, -1),
            explanation: `The number is missing the last digit, likely shortened to hide its true identity.`
        },
        {
            test: num => num === `${baseNumber}0`,
            explanation: `A "0" is added at the end, a common padding technique.`
        },
        {
            test: num => num === baseNumber.slice(1),
            explanation: `The first digit is removed, making the CLI appear like a local number.`
        },
        {
            test: num => num.startsWith(baseNumber) && num.length > baseNumber.length,
            explanation: `Extra digits are added to the end, often done to bypass filters.`
        },
        {
            test: num => num.replace(/^5/, '9') === baseNumber,
            explanation: `The starting digit is changed, making it look like a different operator.`
        },
        {
            test: num => num === baseNumber.slice(0, 9),
            explanation: `The number is truncated to 9 digits, often used in spoofing.`
        },
        {
            test: num => num.includes('000') && num.replace('000', '') === baseNumber,
            explanation: `Zeroes are inserted in the middle, breaking up the number to confuse systems.`
        },
        {
            test: num => num === `${baseNumber}99`,
            explanation: `Two extra digits are added at the end, masking the real number.`
        },
        {
            test: num => num === `${baseNumber}#`,
            explanation: `A special character is added, which could break or bypass parsing.`
        },
        {
            test: num => num === `+${baseNumber}`,
            explanation: `A plus sign is added, pretending to be in international format.`
        },
        {
            test: num => num === `00${baseNumber}`,
            explanation: `The number is rewritten with "00" as international prefix.`
        },
        {
            test: num => num.replace('-', '') === baseNumber,
            explanation: `A hyphen is inserted, trying to fool systems that read numbers strictly.`
        },
        {
            test: num => num.startsWith(baseNumber) && num.length > baseNumber.length + 2,
            explanation: `The number is extended beyond normal length, hiding its real identity.`
        },
        {
            test: num => num === baseNumber.slice(-6),
            explanation: `Only the last 6 digits are kept, posing as a local short number.`
        },
        {
            test: num => num === baseNumber.slice(0, 6),
            explanation: `Only the prefix is used, making the CLI incomplete.`
        },
        {
            test: num => /[a-zA-Z]/.test(num) && num.replace(/[a-zA-Z]/g, '').startsWith(baseNumber.slice(0, 9)),
            explanation: `An alphabet is inserted, making the number invalid but used in fake records.`
        },
        {
            test: num => num === baseNumber.slice(0, 8),
            explanation: `A very short version, missing most digits, often seen in mass-generated CLIs.`
        },
        {
            test: num => num === `0${baseNumber.slice(1)}`,
            explanation: `The starting digit changed from 9 to 0, altering the country code.`
        },
        { test: num => /^0+$/.test(num), explanation: 'All zeros.' },
        { test: num => /^1+$/.test(num), explanation: 'All ones.' },
        { test: num => /^(\d)\1{9,}$/.test(num), explanation: 'Same digit repeated.' },
        { test: num => /^123456789/.test(num), explanation: 'Sequential digits.' },
        { test: num => /^987654321/.test(num), explanation: 'Reverse sequential.' },
        { test: num => /^(0000|1111|2222|3333|4444|5555|6666|7777|8888|9999)/.test(num), explanation: 'Repeated groups.' }
    ];
    
    for (const pattern of manipulationPatterns) {
        if (pattern.test(number)) {
            return { isSuspicious: true, explanation: pattern.explanation };
        }
    }
    
    return { isSuspicious: false, explanation: '' };
}

// 2. Series Numbers Detection
function detectSeriesNumbers(cdrData) {
    const suspicious = [];
    const fromNumberGroups = {};
    
    // Group calls by the first 7 digits of fromNumber
    cdrData.forEach(record => {
        const fromNumber = record.fromNumber;
        const prefix7 = fromNumber.length >= 7 ? fromNumber.slice(0, 7) : null;
        
        if (prefix7) {
            if (!fromNumberGroups[prefix7]) {
                fromNumberGroups[prefix7] = [];
            }
            fromNumberGroups[prefix7].push(record);
        }
    });
    
    // Check each group for series number patterns
    Object.entries(fromNumberGroups).forEach(([prefix, records]) => {
        if (records.length >= 2) { // At least 2 numbers with the same prefix
            const relatedNumbers = records.map(r => r.fromNumber).join(', ');
            records.forEach(record => {
                suspicious.push({
                    ...record,
                    fraudType: 'Series Numbers',
                    explanation: `Series number pattern detected. Number "${record.fromNumber}" shares the same 7-digit prefix (${prefix}) with ${records.length - 1} other numbers: ${relatedNumbers}.`
                });
            });
        }
    });
    
    console.log('Series Numbers detected:', suspicious.length);
    return suspicious;
}

// 3. Duplicate Calls Detection
function detectDuplicateCalls(cdrData) {
    const suspicious = [];
    const callSignatures = {};
    
    cdrData.forEach(record => {
        // Create unique signature for each call (excluding callTime)
        const signature = `${record.fromNumber}_${record.toNumber}_${record.duration}`;
        
        if (!callSignatures[signature]) {
            callSignatures[signature] = [];
        }
        callSignatures[signature].push(record);
    });
    
    // Find duplicates
    Object.values(callSignatures).forEach(duplicateGroup => {
        if (duplicateGroup.length > 1) {
            duplicateGroup.forEach(record => {
                suspicious.push({
                    ...record,
                    fraudType: 'Duplicate Calls',
                    explanation: `Duplicate call record detected. Identical call from "${record.fromNumber}" to "${record.toNumber}" with duration ${record.duration}s found ${duplicateGroup.length} times. This may indicate data manipulation or billing fraud.`
                });
            });
        }
    });
    
    console.log('Duplicate Calls detected:', suspicious.length);
    return suspicious;
}

// 4. Same From, Multiple To Detection
function detectSameFromMultipleTo(cdrData) {
    const suspicious = [];
    const fromNumberCalls = {};
    
    // Group calls by from number
    cdrData.forEach(record => {
        const fromNumber = record.fromNumber;
        if (!fromNumberCalls[fromNumber]) {
            fromNumberCalls[fromNumber] = {
                records: [],
                uniqueToNumbers: new Set()
            };
        }
        fromNumberCalls[fromNumber].records.push(record);
        fromNumberCalls[fromNumber].uniqueToNumbers.add(record.toNumber);
    });
    
    // Check for suspicious patterns
    Object.entries(fromNumberCalls).forEach(([fromNumber, data]) => {
        const uniqueToCount = data.uniqueToNumbers.size;
        const totalCalls = data.records.length;
        
        // Adjusted threshold: One number calling more than 3 unique numbers or 2 unique with 5+ total calls
        if (uniqueToCount > 3 || (uniqueToCount >= 2 && totalCalls >= 5)) {
            console.log(`Same From, Multiple To detected for ${fromNumber}: ${uniqueToCount} unique destinations, ${totalCalls} total calls`);
            data.records.forEach(record => {
                suspicious.push({
                    ...record,
                    fraudType: 'Same From, Multiple To',
                    explanation: `High-volume calling pattern detected. Number "${fromNumber}" made calls to ${uniqueToCount} different numbers (${totalCalls} total calls). This pattern suggests possible telemarketing, robocalling, or other suspicious bulk calling activity.`
                });
            });
        }
    });
    
    console.log('Same From, Multiple To detected:', suspicious.length);
    return suspicious;
}

// 5. Same To, Multiple From Detection
function detectSameToMultipleFrom(cdrData) {
    const suspicious = [];
    const toNumberCalls = {};
    
    // Group calls by to number
    cdrData.forEach(record => {
        const toNumber = record.toNumber;
        if (!toNumberCalls[toNumber]) {
            toNumberCalls[toNumber] = {
                records: [],
                uniqueFromNumbers: new Set()
            };
        }
        toNumberCalls[toNumber].records.push(record);
        toNumberCalls[toNumber].uniqueFromNumbers.add(record.fromNumber);
    });
    
    // Check for suspicious patterns
    Object.entries(toNumberCalls).forEach(([toNumber, data]) => {
        const uniqueFromCount = data.uniqueFromNumbers.size;
        const totalCalls = data.records.length;
        
        // Adjusted threshold: One number receiving calls from more than 5 unique numbers or 3 unique with 10+ total calls
        if (uniqueFromCount > 5 || (uniqueFromCount >= 3 && totalCalls >= 10)) {
            console.log(`Same To, Multiple From detected for ${toNumber}: ${uniqueFromCount} unique sources, ${totalCalls} total calls`);
            data.records.forEach(record => {
                suspicious.push({
                    ...record,
                    fraudType: 'Same To, Multiple From',
                    explanation: `Unusual incoming call pattern detected. Number "${toNumber}" received calls from ${uniqueFromCount} different numbers (${totalCalls} total calls). This may indicate call center operations, premium number fraud, or other suspicious activities.`
                });
            });
        }
    });
    
    console.log('Same To, Multiple From detected:', suspicious.length);
    return suspicious;
}

// Additional utility function for enhanced detection
function detectGeographicAnomalies(records) {
    // Check area codes for anomalies
    const areaCodes = records.map(r => r.fromNumber.substring(0, 3));
    const uniqueAreaCodes = new Set(areaCodes);
    
    // If one number is calling from multiple area codes, it's suspicious
    return uniqueAreaCodes.size > 3 && records.length > 10;
}

function analyzeCallDuration(records) {
    const durations = records.map(r => parseInt(r.duration) || 0);
    const avgDuration = durations.reduce((a, b) => a + b, 0) / durations.length;
    
    // Very short calls (under 10 seconds) in bulk might be suspicious
    const shortCalls = durations.filter(d => d < 10).length;
    const shortCallRatio = shortCalls / durations.length;
    
    return {
        avgDuration,
        shortCallRatio,
        isSuspicious: shortCallRatio > 0.8 && records.length > 20 // 80% short calls
    };
}