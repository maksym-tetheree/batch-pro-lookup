// @ts-nocheck
import { getZdbToken } from "./zoho/auth";
import { connectionAvailable, invokeConnection, zohoReady, ZDB_BASE } from "./zoho/sdk";

function directLookupToken() {
    return String(import.meta.env.VITE_ZDB_TOKEN || "");
}

class BatchProLookupWidget {
    constructor() {
        this.API_ENDPOINT = `${ZDB_BASE}/api/legacy/batch_pro_lookup/`;
        this.searchResults = [];
        this.filteredResults = [];
        this.filteredData = [];
        this.originalData = [];
        this.currentPage = 1;
        this.itemsPerPage = this.loadPageSizePreference() || 25;
        this.sortColumn = null;
        this.sortDirection = 'asc';
        this.isLoading = false;
        this.originalProList = '';
        this.isDuplicatesView = false;
        
        // API field name mapping: short internal name -> API's long field name
        this.apiToInternalMapping = {
            "IPR": "input_reference_number",
            "IPRefCmp": "input_reference_number_compressed",
            "CRef": "cpas_reference_number",
            "RefCmp": "cpas_reference_number_compressed",
            "Type": "reference_number_type",
            "Src": "source_origin",
            "ClmFndDte": "claim_or_refund_date",
            "ClmNbr": "claim_or_entry_number",
            "Stts": "claim_status",
            "Clnt": "client_nid",
            "PClnt": "parent_client_nid",
            "SCAC": "scac",
            "Staf": "scac_suffix",
            "ClmFnds$": "claim_or_refund_amount",
            "Misc": "miscellaneous_string",
            "CrrName": "carrier_name",
            "ClntName": "client_name",
            "UpdDte": "updated_date",
            "UpdTme": "updated_time",
            "ClmType": "claim_type",
            "ClmTypDef": "claim_type_def",
            "BOLNbr": "bol_number",
            "AirWB": "airway_bill_number",
            "InvNbr": "invoice_number",
            "InvPdAmt": "claim_invoice_paid_amount",
            "ChkNbr": "check_number"
        };
        
        // Column display names using short internal names
        this.columnDisplayNames = {
            "ClntName": { abbr: "Client Name", full: "Client Name" },
            "ClmFndDte": { abbr: "Claim Date", full: "Claim or Refund Date" },
            "ClmNbr": { abbr: "Claim Ref #", full: "Claim Reference Number" },
            "Stts": { abbr: "Claim Status", full: "Claim Status" },
            "Clnt": { abbr: "Client ID", full: "Client ID" },
            "PClnt": { abbr: "Parent Client ID", full: "Parent Client ID" },
            "SCAC": { abbr: "SCAC", full: "SCAC" },
            "Staf": { abbr: "SCAC Suffix", full: "SCAC Suffix" },
            "ClmFnds$": { abbr: "Pro Claim Amt", full: "Pro Claim Amount" },
            "Misc": { abbr: "Miscellaneous String", full: "Miscellaneous String" },
            "CrrName": { abbr: "Carrier Name", full: "Carrier Name" },
            "IPR": { abbr: "Input PRO #", full: "Input PRO Number" },
            "IPRefCmp": { abbr: "Input PRO Cmp", full: "Input PRO Number Compressed" },
            "CRef": { abbr: "CPAS Ref #", full: "CPAS Reference Number" },
            "RefCmp": { abbr: "CPAS Ref Cmp", full: "CPAS Reference Compressed" },
            "Type": { abbr: "Ref Type", full: "Reference Number Type" },
            "Src": { abbr: "Source", full: "Source Origin" },
            "UpdDte": { abbr: "Updated Date", full: "Updated Date" },
            "UpdTme": { abbr: "Updated Time", full: "Updated Time" },
            "ClmType": { abbr: "Claim Type", full: "Claim Type" },
            "ClmTypDef": { abbr: "Claim Type", full: "Claim Type" },
            "BOLNbr": { abbr: "Waybill/BOL", full: "Waybill / BOL Number" },
            "AirWB": { abbr: "Airway Bill", full: "Airway Bill Number" },
            "InvNbr": { abbr: "Invoice #", full: "Invoice Number" },
            "InvPdAmt": { abbr: "Inv Paid Amt", full: "Invoice Paid Amount" },
            "ChkNbr": { abbr: "Check #", full: "Check Number" }
        };
        
        // Column size classes based on typical content length
        this.columnSizeClasses = {
            "Type": "col-xs",     // Reference Number Type - 3-letter codes (BOL, PRO, INV)
            "Stts": "col-xs",     // Claim Status - short (CL, CA)
            "IPR": "col-sm",      // Input Reference Number - short (123, 1234)
            "IPRefCmp": "col-sm", // Input Ref Compressed - short (123, 1234)
            "RefCmp": "col-sm",   // CPAS Ref Compressed - short (123, 1234)
            "SCAC": "col-sm",     // SCAC - 4-letter codes (EURO, GFPL, HJBT)
            "Src": "col-sm",      // Source Origin - short codes (CLMFB, REFUND)
            "Clnt": "col-msm",    // Client ID - 4-5 digits (1110, 3000, 7500)
            "PClnt": "col-msm",   // Parent Client ID - 4-5 digits
            "Staf": "col-msm",    // SCAC Suffix - 4 digits (3027, 1300)
            "ChkNbr": "col-msm",  // Check Number
            "CRef": "col-md",     // CPAS Reference - medium (123TEST, BOL0123)
            "ClmNbr": "col-md",   // Claim Number - 7 digits (6154972, 5404025)
            "ClmFndDte": "col-md",// Date - 10 chars (2024-02-20)
            "UpdDte": "col-md",   // Updated Date - 10 chars (2024-02-20)
            "UpdTme": "col-md",   // Updated Time - 8 chars (14:30:00)
            "ClmType": "col-md",  // Claim Type
            "ClmTypDef": "col-md",// Claim Type Definition
            "ClmFnds$": "col-mlg",// Pro Claim Amount - decimals (-110.00, 3239.87)
            "InvPdAmt": "col-mlg",// Invoice Paid Amount
            "BOLNbr": "col-mlg",  // Waybill / BOL Number
            "AirWB": "col-mlg",   // Airway Bill Number
            "InvNbr": "col-lg",   // Invoice Number
            "ClntName": "col-lg", // Client Name - short names (COMPANY INC, ESS LLC)
            "CrrName": "col-lg",  // Carrier Name - company names
            "Misc": "col-xl"      // Miscellaneous String - long text (CLMNBR=6154972)
        };
        
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => this.init());
        } else {
            this.init();
        }
    }

    init() {
        this.setupEventListeners();
        this.initializeUI();
    }

    setupEventListeners() {
        const proInput = document.getElementById('proNumbers');
        if (proInput) {
            proInput.addEventListener('input', () => this.handleProInputChange());
        }

        const clearButton = document.getElementById('clear-button');
        if (clearButton) {
            clearButton.addEventListener('click', () => this.handleClear());
        }

        const searchButton = document.getElementById('search-button');
        if (searchButton) {
            searchButton.addEventListener('click', () => this.handleSearch());
        }

        const exportExcelButton = document.getElementById('export-excel-button');
        if (exportExcelButton) {
            exportExcelButton.addEventListener('click', () => this.handleExportExcel());
        }

        // Show Duplicates / Show List button handlers
        const showDuplicatesButton = document.getElementById('show-duplicates-button');
        if (showDuplicatesButton) {
            showDuplicatesButton.addEventListener('click', () => this.handleShowDuplicates());
        }

        const showListButton = document.getElementById('show-list-button');
        if (showListButton) {
            showListButton.addEventListener('click', () => this.handleShowList());
        }

        // Exact match checkbox - toggle lookup dropdown visibility
        const exactMatchCheckbox = document.getElementById('exact-match-checkbox');
        if (exactMatchCheckbox) {
            exactMatchCheckbox.addEventListener('change', () => this.handleExactMatchToggle());
        }

        // Modal close handlers
        const closeModalButton = document.getElementById('close-modal-button');
        if (closeModalButton) {
            closeModalButton.addEventListener('click', () => this.closeClaimDetailsModal());
        }

        const modalOverlay = document.querySelector('.modal-overlay');
        if (modalOverlay) {
            modalOverlay.addEventListener('click', () => this.closeClaimDetailsModal());
        }
    }

    initializeUI() {
        this.updateProCounter();
        this.updateSearchButton();
        this.showEmptyState();
    }

    handleProInputChange() {
        this.updateProCounter();
        this.updateSearchButton();
        this.updateDuplicatesButton();
        this.clearValidationErrors();
    }

    handleClear() {
        const proInput = document.getElementById('proNumbers');
        if (proInput) {
            proInput.value = '';
            proInput.classList.remove('error');
            this.updateProCounter();
            this.updateSearchButton();
            this.clearValidationErrors();
        }
    }

    handleExactMatchToggle() {
        const exactMatchCheckbox = document.getElementById('exact-match-checkbox');
        const lookupByContainer = document.getElementById('lookup-by-container');
        
        if (exactMatchCheckbox && lookupByContainer) {
            if (exactMatchCheckbox.checked) {
                lookupByContainer.style.display = 'block';
            } else {
                lookupByContainer.style.display = 'none';
                // Reset to default when hidden
                const lookupBySelect = document.getElementById('lookup-by-select');
                if (lookupBySelect) {
                    lookupBySelect.value = 'all';
                }
            }
        }
    }

    async handleSearch() {
        const proInput = document.getElementById('proNumbers');
        if (!proInput) return;

        const proNumbers = this.parseProNumbers(proInput.value);
        const validation = this.validateProNumbers(proNumbers);

        if (!validation.isValid) {
            this.showValidationErrors(validation.errors);
            proInput.classList.add('error');
            return;
        }

        this.clearValidationErrors();
        proInput.classList.remove('error');
        this.setLoading(true);

        try {
            const results = await this.searchProNumbers(proNumbers);
            console.log('Search results:', results);
            console.log('Results length:', results.length);
            console.log('First result:', results[0]);
            this.searchResults = results;
            this.filteredResults = results;
            this.showResults(results);
            this.showToast('Search completed', `Found ${results.length} records`, 'success');
        } catch (error) {
            console.error('Search failed:', error);
            this.showValidationErrors([error.message || 'Search failed. Please try again.']);
            this.showToast('Search failed', error.message || 'Search failed. Please try again.', 'error');
        } finally {
            this.setLoading(false);
        }
    }

    async handleExportExcel() {
        if (this.filteredResults.length === 0) {
            this.showToast('No data to export', 'Please search for records first or adjust filters', 'error');
            return;
        }

        try {
            await this.exportToExcel(this.filteredResults);
            this.showToast('Export successful', `Excel file with ${this.filteredResults.length} records has been downloaded`, 'success');
        } catch (error) {
            this.showToast('Export failed', 'Failed to generate Excel file', 'error');
        }
    }

    parseProNumbers(input) {
        return input
            .split(/[\n,\s]+/)
            .map(pro => pro.trim())
            .filter(pro => pro.length > 0);
    }

    validateProNumbers(pros) {
        const errors = [];

        if (pros.length === 0) {
            errors.push("Please enter at least one PRO number");
        }

        if (pros.length > 5000) {
            errors.push("Maximum 5,000 PRO numbers allowed");
        }

        const invalidPros = pros.filter(pro => !/^[a-zA-Z0-9\-]+$/.test(pro));
        if (invalidPros.length > 0) {
            errors.push(`Invalid PRO numbers: ${invalidPros.slice(0, 5).join(", ")}${invalidPros.length > 5 ? "..." : ""}`);
        }

        return {
            isValid: errors.length === 0,
            errors
        };
    }

    // Duplicate detection methods
    detectDuplicates(pros) {
        const counts = {};
        const duplicates = [];
        
        // Count occurrences
        pros.forEach(pro => {
            counts[pro] = (counts[pro] || 0) + 1;
        });
        
        // Return ALL instances of values that appear more than once
        pros.forEach(pro => {
            if (counts[pro] > 1) {
                duplicates.push(pro);
            }
        });
        
        return duplicates;
    }
    
    getUniqueDuplicates(pros) {
        const counts = {};
        const uniqueDuplicates = [];
        
        // Count occurrences
        pros.forEach(pro => {
            counts[pro] = (counts[pro] || 0) + 1;
        });
        
        // Return unique values that appear more than once
        Object.keys(counts).forEach(pro => {
            if (counts[pro] > 1) {
                uniqueDuplicates.push(pro);
            }
        });
        
        return uniqueDuplicates;
    }

    handleShowDuplicates() {
        const proInput = document.getElementById('proNumbers');
        if (!proInput) return;

        const currentValue = proInput.value;
        this.originalProList = currentValue;
        
        const pros = this.parseProNumbers(currentValue);
        const duplicates = this.detectDuplicates(pros);
        const uniqueDuplicates = this.getUniqueDuplicates(pros);
        
        if (uniqueDuplicates.length === 0) {
            this.showToast('No duplicates', 'No duplicate PRO numbers found', 'info');
            return;
        }

        proInput.value = duplicates.join('\n');
        this.isDuplicatesView = true;
        this.updateProCounter();
        this.updateDuplicatesButton();
        this.showToast('Duplicates shown', `Showing ${duplicates.length} duplicate instance(s)`, 'success');
    }

    handleShowList() {
        const proInput = document.getElementById('proNumbers');
        if (!proInput) return;

        proInput.value = this.originalProList;
        this.isDuplicatesView = false;
        this.updateProCounter();
        this.updateDuplicatesButton();
        this.showToast('Full list restored', 'All PRO numbers restored', 'success');
    }

    updateDuplicatesButton() {
        const proInput = document.getElementById('proNumbers');
        const showDuplicatesButton = document.getElementById('show-duplicates-button');
        const showListButton = document.getElementById('show-list-button');
        
        if (!proInput || !showDuplicatesButton || !showListButton) return;

        const currentValue = proInput.value;
        const pros = this.parseProNumbers(currentValue);
        const uniqueDuplicates = this.getUniqueDuplicates(pros);
        const hasDuplicates = uniqueDuplicates.length > 0;

        if (this.isDuplicatesView) {
            showDuplicatesButton.style.display = 'none';
            showListButton.style.display = 'inline-flex';
        } else {
            showDuplicatesButton.style.display = hasDuplicates ? 'inline-flex' : 'none';
            showListButton.style.display = 'none';
        }
    }

    // localStorage methods for page size preference
    savePageSizePreference(pageSize) {
        try {
            localStorage.setItem('batchProLookup_pageSize', pageSize.toString());
        } catch (e) {
            console.warn('Could not save page size preference:', e);
        }
    }

    loadPageSizePreference() {
        try {
            const saved = localStorage.getItem('batchProLookup_pageSize');
            if (saved) {
                return saved === 'all' ? 'all' : parseInt(saved);
            }
        } catch (e) {
            console.warn('Could not load page size preference:', e);
        }
        return 25; // Default value
    }

    // Extract results and next URL from a Zoho connection payload.
    extractPageData(response) {
        console.log('Extracting page data from response...');

        if (response && Array.isArray(response.results)) {
            return { results: response.results, next: response.next || null };
        }
        if (Array.isArray(response)) {
            return { results: response, next: null };
        }

        // Try to extract data from statusInfo first
        if (response.details && response.details.statusInfo) {
            console.log('Found statusInfo:', response.details.statusInfo);
            const statusInfo = response.details.statusInfo;
            const data = typeof statusInfo === 'string' ? JSON.parse(statusInfo) : statusInfo;
            console.log('Parsed statusInfo data:', data);
            
            if (data && Array.isArray(data.results)) {
                return {
                    results: data.results,
                    next: data.next || null
                };
            } else if (Array.isArray(data)) {
                return {
                    results: data,
                    next: null
                };
            }
        }

        // Parse the response from Zoho CONNECTION
        // The actual data is in response.details.statusMessage as a JSON string
        if (response.code === 'SUCCESS' && response.details && response.details.statusMessage) {
            const statusMessage = response.details.statusMessage;
            console.log('Found statusMessage:', statusMessage);
            
            // Handle empty response (end of pagination)
            if (statusMessage === '' || (typeof statusMessage === 'object' && statusMessage.statusMessage === '' && statusMessage.status === 'true')) {
                console.log('Empty response detected - end of pagination');
                return { results: [], next: null };
            }
            
            // Parse the JSON string (avoid parsing empty strings)
            let data;
            if (typeof statusMessage === 'string' && statusMessage.trim() !== '') {
                data = JSON.parse(statusMessage);
            } else {
                data = statusMessage;
            }
            console.log('Parsed statusMessage data:', data);
            
            // Extract results array and next URL
            if (data && Array.isArray(data.results)) {
                return {
                    results: data.results,
                    next: data.next || null
                };
            } else if (Array.isArray(data)) {
                return {
                    results: data,
                    next: null
                };
            }
        }
        
        // Fallback for other response formats
        let data;
        if (response.details && response.details.statusMessage) {
            const apiData = response.details.statusMessage;
            data = typeof apiData === 'string' && apiData.trim() !== '' ? JSON.parse(apiData) : apiData;
        } else if (typeof response === 'string' && response.trim() !== '') {
            data = JSON.parse(response);
        } else {
            data = response.details || response;
        }

        // Extract results and next URL
        if (data && Array.isArray(data.results)) {
            return {
                results: data.results,
                next: data.next || null
            };
        } else if (Array.isArray(data)) {
            return {
                results: data,
                next: null
            };
        }
        
        console.warn('Could not extract results from response');
        return { results: [], next: null };
    }

    // Transform API data from long field names to short internal names
    transformApiRecord(apiRecord) {
        const transformed = {};
        for (const [shortName, longName] of Object.entries(this.apiToInternalMapping)) {
            transformed[shortName] = apiRecord[longName] || "";
        }
        return transformed;
    }

    async searchDirect(parameters) {
        const token = directLookupToken();
        if (!token) {
            throw new Error("Open this widget from the Zoho CRM web tab. The connection is not available in a standalone browser tab.");
        }
        let url = this.API_ENDPOINT;
        const rows = [];
        for (let page = 0; page < 10 && url; page += 1) {
            if (url.startsWith("http://")) url = `https://${url.slice("http://".length)}`;
            const response = await fetch(url, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify(parameters)
            });
            if (!response.ok) throw new Error(`Lookup failed (${response.status})`);
            const body = await response.json();
            if (Array.isArray(body.results)) rows.push(...body.results);
            url = body.next || "";
        }
        return rows.map(record => this.transformApiRecord(record));
    }

    async searchProNumbers(pros) {
        const exactMatchCheckbox = document.getElementById('exact-match-checkbox');
        const isExactMatch = exactMatchCheckbox ? exactMatchCheckbox.checked : false;
        const lookupBySelect = document.getElementById('lookup-by-select');
        const lookupByValue = isExactMatch && lookupBySelect ? lookupBySelect.value : "all";
        const parameters = {
            pros: pros,
            lookup_by: lookupByValue,
            method: isExactMatch ? "exact" : "fuzzy"
        };

        await zohoReady();
        if (!connectionAvailable()) return this.searchDirect(parameters);

        const token = await getZdbToken();
        console.log('Sending pros to API:', pros);

        let allResults = [];
        let nextUrl = this.API_ENDPOINT;
        let pageCount = 0;
        const MAX_PAGES = 50;

        while (nextUrl && pageCount < MAX_PAGES) {
            pageCount++;
            if (nextUrl.startsWith('http://')) nextUrl = nextUrl.replace('http://', 'https://');
            console.log(`Fetching page ${pageCount}:`, nextUrl);
            const response = await invokeConnection({
                url: nextUrl,
                method: "POST",
                parameters,
                headers: { Authorization: `Bearer ${token}` }
            });
            const { results, next } = this.extractPageData(response);
            if (results && results.length > 0) allResults = allResults.concat(results);
            nextUrl = next || null;
        }

        console.log(`Pagination complete. Pages: ${pageCount}. Results: ${allResults.length}`);
        return allResults.map(record => this.transformApiRecord(record));
    }

    updateProCounter() {
        const proInput = document.getElementById('proNumbers');
        const counter = document.getElementById('pro-counter');
        
        if (!proInput || !counter) return;

        const proNumbers = this.parseProNumbers(proInput.value);
        const count = proNumbers.length;

        counter.textContent = `${count} / 5,000`;
        
        counter.className = 'counter';
        if (count > 5000) {
            counter.classList.add('error');
        } else if (count > 4500) {
            counter.classList.add('warning');
        }
    }

    updateSearchButton() {
        const proInput = document.getElementById('proNumbers');
        const searchButton = document.getElementById('search-button');
        
        if (!proInput || !searchButton) return;

        const proNumbers = this.parseProNumbers(proInput.value);
        const count = proNumbers.length;
        const canSearch = count > 0 && count <= 5000 && !this.isLoading;

        searchButton.disabled = !canSearch;
    }

    setLoading(loading) {
        this.isLoading = loading;
        const searchButtonText = document.getElementById('search-button-text');
        const loadingState = document.getElementById('loading-state');

        if (loading) {
            if (searchButtonText) searchButtonText.textContent = 'Searching...';
            if (loadingState) loadingState.classList.remove('hidden');
        } else {
            if (searchButtonText) searchButtonText.textContent = 'Search Records';
            if (loadingState) loadingState.classList.add('hidden');
        }

        this.updateSearchButton();
    }

    showValidationErrors(errors) {
        const errorContainer = document.getElementById('validation-errors');
        const errorList = document.getElementById('error-list');

        if (!errorContainer || !errorList) return;

        if (errors.length > 0) {
            errorList.innerHTML = errors.map(error => `<li>• ${error}</li>`).join('');
            errorContainer.classList.remove('hidden');
        } else {
            errorContainer.classList.add('hidden');
        }
    }

    clearValidationErrors() {
        this.showValidationErrors([]);
    }

    showEmptyState() {
        const emptyState = document.getElementById('empty-state');
        const dataTableContainer = document.getElementById('data-table-container');
        const tableControlsHeader = document.getElementById('table-controls-header');
        const paginationFooter = document.getElementById('pagination-footer');

        if (emptyState) emptyState.classList.remove('hidden');
        if (dataTableContainer) dataTableContainer.classList.add('hidden');
        if (tableControlsHeader) tableControlsHeader.classList.add('hidden');
        if (paginationFooter) paginationFooter.classList.add('hidden');

        this.updateRecordCount(0);
        this.updateExportButtons(false);
    }

    showResults(results) {
        const emptyState = document.getElementById('empty-state');
        const dataTableContainer = document.getElementById('data-table-container');
        const tableControlsHeader = document.getElementById('table-controls-header');
        const paginationFooter = document.getElementById('pagination-footer');

        if (emptyState) emptyState.classList.add('hidden');
        if (dataTableContainer) dataTableContainer.classList.remove('hidden');
        if (tableControlsHeader) tableControlsHeader.classList.remove('hidden');
        if (paginationFooter) paginationFooter.classList.remove('hidden');

        this.renderDataTable(results);
        this.updateRecordCount(results.length);
        this.updateExportButtons(results.length > 0);
    }

    renderDataTable(data) {
        const tableContainer = document.getElementById('data-table');
        if (!tableContainer) return;

        this.originalData = data;
        this.filteredData = [...data];
        this.currentPage = 1;
        this.sortColumn = null;
        this.sortDirection = 'asc';

        const headers = ["IPR", "IPRefCmp", "CRef", "RefCmp", "Type", "Src", "CrrName", "ClntName", "ClmFndDte", "ClmNbr", "Stts", "Clnt", "PClnt", "SCAC", "Staf", "ClmFnds$", "Misc", "UpdDte", "UpdTme", "ClmTypDef", "BOLNbr", "InvNbr", "InvPdAmt", "ChkNbr"];
        
        const currentPageData = this.getCurrentPageData();
        const hasNoResults = currentPageData.length === 0;
        
        let tableHTML = `
            <div class="table-container">
                <table class="data-table">
                    <thead>
                        <tr>
                            ${headers.map(header => {
                                const sizeClass = this.columnSizeClasses[header] || 'col-lg';
                                return `
                                <th class="sortable-header ${sizeClass}" data-column="${header}" title="${this.columnDisplayNames[header].full}">
                                    <div class="th-content">
                                        <span class="th-text">${this.columnDisplayNames[header].full}</span>
                                        <span class="sort-indicator" data-column="${header}">⇅</span>
                                    </div>
                                    <input 
                                        type="text" 
                                        placeholder="Filter ${this.columnDisplayNames[header].full}" 
                                        class="column-filter" 
                                        data-column="${header}"
                                        onclick="event.stopPropagation()"
                                    />
                                </th>
                            `}).join('')}
                        </tr>
                    </thead>
                    <tbody id="table-body">
                        ${this.renderTableRows(currentPageData)}
                    </tbody>
                </table>
            </div>
            ${hasNoResults ? `
                <div class="no-results-message" style="text-align: center; padding: 40px 20px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; margin-top: 16px;">
                    <i class="pi pi-info-circle" style="font-size: 32px; color: #64748b; margin-bottom: 12px;"></i>
                    <h4 style="margin: 0 0 8px 0; color: #334155; font-size: 18px; font-weight: 600;">No records found</h4>
                    <p style="margin: 0; color: #64748b; font-size: 14px;">Try adjusting your search</p>
                </div>
            ` : ''}
        `;

        tableContainer.innerHTML = tableHTML;
        
        // Update pagination footer
        const paginationInfo = document.getElementById('pagination-info');
        const paginationButtons = document.getElementById('pagination-buttons');
        if (paginationInfo) {
            paginationInfo.textContent = this.getPaginationInfo();
        }
        if (paginationButtons) {
            paginationButtons.innerHTML = this.renderPaginationButtons();
        }
        
        this.attachTableEventListeners(headers);
    }

    renderTableRows(data) {
        const headers = ["IPR", "IPRefCmp", "CRef", "RefCmp", "Type", "Src", "CrrName", "ClntName", "ClmFndDte", "ClmNbr", "Stts", "Clnt", "PClnt", "SCAC", "Staf", "ClmFnds$", "Misc", "UpdDte", "UpdTme", "ClmTypDef", "BOLNbr", "InvNbr", "InvPdAmt", "ChkNbr"];
        
        return data.map((row, index) => `
            <tr class="clickable-row" data-claim-number="${this.escapeHtml(row['ClmNbr'] || '')}" data-source="${this.escapeHtml(row['Src'] || '')}" style="cursor: pointer;">
                ${headers.map(header => {
                    const sizeClass = this.columnSizeClasses[header] || 'col-lg';
                    return `<td class="${sizeClass}">${this.escapeHtml(row[header] || '')}</td>`;
                }).join('')}
            </tr>
        `).join('');
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    getCurrentPageData() {
        if (this.itemsPerPage === 'all') {
            return this.filteredData;
        }
        
        const startIndex = (this.currentPage - 1) * this.itemsPerPage;
        const endIndex = startIndex + this.itemsPerPage;
        return this.filteredData.slice(startIndex, endIndex);
    }

    getTotalPages() {
        if (this.itemsPerPage === 'all') return 1;
        return Math.ceil(this.filteredData.length / this.itemsPerPage);
    }

    getPaginationInfo() {
        if (this.itemsPerPage === 'all' || this.filteredData.length === 0) {
            return this.filteredData.length === 0
                ? "Showing 0 of 0 entries"
                : `Showing all ${this.filteredData.length} entries`;
        }
        
        const startIndex = (this.currentPage - 1) * this.itemsPerPage + 1;
        const endIndex = Math.min(this.currentPage * this.itemsPerPage, this.filteredData.length);
        return `Showing ${startIndex} to ${endIndex} of ${this.filteredData.length} entries`;
    }

    renderPaginationButtons() {
        const totalPages = this.getTotalPages();
        if (totalPages <= 1) return '';

        let buttons = [];
        
        buttons.push(`<button class="page-btn" data-page="prev" ${this.currentPage <= 1 ? 'disabled' : ''}>Previous</button>`);

        const maxVisible = 5;
        let startPage = Math.max(1, this.currentPage - Math.floor(maxVisible / 2));
        let endPage = Math.min(totalPages, startPage + maxVisible - 1);
        
        if (endPage - startPage < maxVisible - 1) {
            startPage = Math.max(1, endPage - maxVisible + 1);
        }

        for (let i = startPage; i <= endPage; i++) {
            const isActive = i === this.currentPage;
            buttons.push(`<button class="page-btn ${isActive ? 'active' : ''}" data-page="${i}">${i}</button>`);
        }

        buttons.push(`<button class="page-btn" data-page="next" ${this.currentPage >= totalPages ? 'disabled' : ''}>Next</button>`);

        return buttons.join('');
    }

    attachTableEventListeners(headers) {
        const itemsPerPageSelect = document.getElementById('items-per-page-header');
        if (itemsPerPageSelect) {
            // Set the dropdown to the saved preference
            itemsPerPageSelect.value = this.itemsPerPage;
            
            itemsPerPageSelect.addEventListener('change', (e) => {
                this.itemsPerPage = e.target.value === 'all' ? 'all' : parseInt(e.target.value);
                this.savePageSizePreference(this.itemsPerPage);
                this.currentPage = 1;
                this.refreshTable();
            });
        }

        const filterInputs = document.querySelectorAll('.column-filter');
        filterInputs.forEach(input => {
            input.addEventListener('input', () => this.handleColumnFilter());
        });

        const sortHeaders = document.querySelectorAll('.sortable-header');
        sortHeaders.forEach(header => {
            header.addEventListener('click', (e) => {
                if (e.target.classList.contains('column-filter')) return;
                const column = header.dataset.column;
                this.handleColumnSort(column);
            });
        });

        // Add click handlers to table rows
        const rows = document.querySelectorAll('.clickable-row');
        rows.forEach(row => {
            row.addEventListener('click', () => {
                const claimNumber = row.dataset.claimNumber;
                const source = row.dataset.source;
                if (claimNumber && claimNumber.trim()) {
                    this.openClaimDetails(claimNumber, source);
                }
            });
        });

        this.attachPaginationListeners();
    }

    attachPaginationListeners() {
        const paginationButtons = document.querySelectorAll('.page-btn');
        paginationButtons.forEach(button => {
            button.addEventListener('click', (e) => {
                if (button.disabled) return;
                
                const page = e.target.dataset.page;
                if (page === 'prev' && this.currentPage > 1) {
                    this.currentPage--;
                } else if (page === 'next' && this.currentPage < this.getTotalPages()) {
                    this.currentPage++;
                } else if (!isNaN(parseInt(page))) {
                    this.currentPage = parseInt(page);
                }
                
                this.refreshTable();
            });
        });
    }

    handleColumnFilter() {
        const filters = {};
        document.querySelectorAll('.column-filter').forEach(input => {
            const col = input.dataset.column;
            const val = input.value.toLowerCase().trim();
            if (val) {
                filters[col] = val;
            }
        });

        this.filteredData = this.originalData.filter(row => {
            return Object.entries(filters).every(([col, filterVal]) => {
                const cellValue = (row[col] || '').toString().toLowerCase();
                return cellValue.includes(filterVal);
            });
        });

        this.currentPage = 1;
        this.refreshTable();
        
        this.filteredResults = this.filteredData;
        this.updateRecordCount(this.filteredData.length);
        this.updateExportButtons(this.filteredData.length > 0);
    }

    handleColumnSort(column) {
        if (this.sortColumn === column) {
            this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
        } else {
            this.sortColumn = column;
            this.sortDirection = 'asc';
        }

        this.filteredData.sort((a, b) => {
            const aVal = (a[column] || '').toString();
            const bVal = (b[column] || '').toString();
            
            const aNum = parseFloat(aVal);
            const bNum = parseFloat(bVal);
            
            let comparison;
            if (!isNaN(aNum) && !isNaN(bNum)) {
                comparison = aNum - bNum;
            } else {
                comparison = aVal.localeCompare(bVal, undefined, { numeric: true });
            }
            
            return this.sortDirection === 'asc' ? comparison : -comparison;
        });

        document.querySelectorAll('.sort-indicator').forEach(indicator => {
            const col = indicator.dataset.column;
            if (col === column) {
                indicator.textContent = this.sortDirection === 'asc' ? '↑' : '↓';
                indicator.classList.add('active');
            } else {
                indicator.textContent = '⇅';
                indicator.classList.remove('active');
            }
        });

        this.currentPage = 1;
        this.refreshTable();
        this.filteredResults = this.filteredData;
    }

    refreshTable() {
        const tableBody = document.getElementById('table-body');
        if (tableBody) {
            tableBody.innerHTML = this.renderTableRows(this.getCurrentPageData());
            
            // Re-attach row click handlers after refresh
            const rows = document.querySelectorAll('.clickable-row');
            rows.forEach(row => {
                row.addEventListener('click', () => {
                    const claimNumber = row.dataset.claimNumber;
                    const source = row.dataset.source;
                    if (claimNumber && claimNumber.trim()) {
                        this.openClaimDetails(claimNumber, source);
                    }
                });
            });
        }

        const paginationInfo = document.getElementById('pagination-info');
        if (paginationInfo) {
            paginationInfo.textContent = this.getPaginationInfo();
        }

        const paginationButtons = document.getElementById('pagination-buttons');
        if (paginationButtons) {
            paginationButtons.innerHTML = this.renderPaginationButtons();
            this.attachPaginationListeners();
        }
    }

    updateRecordCount(count) {
        const recordCount = document.getElementById('record-count');
        if (recordCount) {
            recordCount.textContent = `${count} Records`;
        }
    }

    updateExportButtons(enabled) {
        const excelButton = document.getElementById('export-excel-button');
        if (excelButton) excelButton.disabled = !enabled;
    }

    async exportToExcel(data, filename = "freight-bill-records.xlsx") {
        const ExcelJS = (await import("exceljs")).default;
        const workbook = new ExcelJS.Workbook();
        const sheet = workbook.addWorksheet("Freight Bill Records");
        const dataKeys = ["IPR", "IPRefCmp", "CRef", "RefCmp", "Type", "Src", "CrrName", "ClntName", "ClmFndDte", "ClmNbr", "Stts", "Clnt", "PClnt", "SCAC", "Staf", "ClmFnds$", "Misc", "UpdDte", "UpdTme", "ClmTypDef", "BOLNbr", "InvNbr", "InvPdAmt", "ChkNbr"];
        const numericKeys = new Set(["ClmFnds$", "InvPdAmt"]);
        const header = sheet.addRow(dataKeys.map(key => this.columnDisplayNames[key].full));
        header.font = { bold: true };
        header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };

        data.forEach(record => {
            sheet.addRow(dataKeys.map(key => {
                const value = record[key] || "";
                if (numericKeys.has(key) && value !== "") {
                    const numValue = parseFloat(value);
                    return isNaN(numValue) ? value : numValue;
                }
                return value;
            }));
        });

        dataKeys.forEach((key, index) => {
            const column = sheet.getColumn(index + 1);
            column.width = 18;
            if (numericKeys.has(key)) column.numFmt = "#,##0.00";
        });

        const buffer = await workbook.xlsx.writeBuffer();
        const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = filename;
        link.click();
        URL.revokeObjectURL(link.href);
    }

    showToast(title, description, type = 'success') {
        const container = document.getElementById('toast-container');
        if (!container) return;

        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.innerHTML = `
            <div class="toast-title">${title}</div>
            <div class="toast-description">${description}</div>
        `;

        container.appendChild(toast);

        setTimeout(() => {
            if (toast.parentNode) {
                toast.parentNode.removeChild(toast);
            }
        }, 5000);
    }

    // Claim Details Methods
    async openClaimDetails(claimNumber, source) {
        const modal = document.getElementById('claim-details-modal');
        const modalBody = document.getElementById('claim-details-body');
        const modalTitle = document.querySelector('.modal-title h2');
        
        if (!modal || !modalBody) return;

        // Determine if this is a refund or claim based on source
        const isRefund = source === 'RfndXFC';
        const recordType = isRefund ? 'Refund' : 'Claim';
        const recordLabel = isRefund ? 'Entry' : 'Claim';

        // Update modal title
        if (modalTitle) {
            modalTitle.textContent = `${recordType} Details`;
        }

        // Show modal with loading state
        modal.classList.remove('hidden');
        modalBody.innerHTML = `
            <div class="loading-modal">
                <div class="spinner-container">
                    <div class="spinner"></div>
                </div>
                <h4>Loading ${recordType} Details</h4>
                <p>Fetching information for ${recordLabel} #${claimNumber}...</p>
            </div>
        `;

        try {
            const data = await this.fetchRecordDetails(claimNumber, isRefund);
            console.log(`${recordType} data received:`, data);
            console.log(`${recordType} data keys:`, Object.keys(data));
            modalBody.innerHTML = this.renderRecordDetails(data, isRefund);
            if (!isRefund) {
                this.attachFreightBillToggles();
            }
        } catch (error) {
            console.error(`Error loading ${recordType.toLowerCase()} details:`, error);
            modalBody.innerHTML = `
                <div class="loading-modal">
                    <h4 style="color: #ef4444;">Error Loading ${recordType}</h4>
                    <p>${error.message || `Failed to load ${recordType.toLowerCase()} details. Please try again.`}</p>
                </div>
            `;
            this.showToast('Error', `Failed to load ${recordType.toLowerCase()} details`, 'error');
        }
    }

    async fetchRecordDetails(entryNumber, isRefund = false) {
        await zohoReady();
        if (!connectionAvailable()) {
            const token = directLookupToken();
            if (!token) {
                throw new Error("Open this widget from the Zoho CRM web tab. The connection is not available in a standalone browser tab.");
            }
            const path = isRefund ? "refunds" : "claims";
            const response = await fetch(`${ZDB_BASE}/api/legacy/${path}/${encodeURIComponent(entryNumber)}/`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            if (!response.ok) throw new Error(`Record failed (${response.status})`);
            return this.unwrapRecord(await response.json());
        }
        const token = await getZdbToken();
        const endpoint = isRefund
            ? `${ZDB_BASE}/api/legacy/refunds/${encodeURIComponent(entryNumber)}/`
            : `${ZDB_BASE}/api/legacy/claims/${encodeURIComponent(entryNumber)}/`;
        const response = await invokeConnection({
            url: endpoint,
            method: "GET",
            headers: { Authorization: `Bearer ${token}` }
        });
        return this.unwrapRecord(response);
    }

    unwrapRecord(body) {
        if (!body || typeof body !== "object") throw new Error("Unexpected response format from API");
        if (body.claim_number || body.entry_number || body.freight_bills || body.id) return body;
        if (body.details && body.details.statusMessage) {
            const data = typeof body.details.statusMessage === "string"
                ? JSON.parse(body.details.statusMessage)
                : body.details.statusMessage;
            if (data && typeof data === "object") return data;
        }
        if (typeof body.statusMessage === "string" && body.statusMessage.trim().startsWith("{")) {
            return JSON.parse(body.statusMessage);
        }
        if (Object.keys(body).length > 3) return body;
        throw new Error("Unexpected response format from API");
    }

    renderRecordDetails(data, isRefund = false) {
        // Render all fields dynamically using the actual field names from the API
        const freightBills = !isRefund ? (data.freight_bills || []) : [];
        const excludeFields = ['freight_bills'];
        
        // Get all field names except freight_bills
        let allFields = Object.keys(data).filter(key => !excludeFields.includes(key));
        
        // Move claim_number or entry_number to the first position if it exists
        const numberFieldIndex = allFields.findIndex(field => 
            field.toLowerCase() === 'claim_number' || field.toLowerCase() === 'entry_number'
        );
        if (numberFieldIndex > 0) {
            const numberField = allFields.splice(numberFieldIndex, 1)[0];
            allFields.unshift(numberField);
        }
        
        const sectionTitle = isRefund ? 'Refund Details' : 'Claim Details';
        
        return `
            <div class="claim-section">
                <h3 class="section-title">${sectionTitle}</h3>
                <div class="claim-grid">
                    ${allFields.map(fieldName => {
                        const value = data[fieldName];
                        // Check if it's a currency field (contains 'amt', 'amount', or ends with 'usd')
                        const isCurrency = fieldName.toLowerCase().includes('amt') || 
                                          fieldName.toLowerCase().includes('amount') || 
                                          fieldName.toLowerCase().endsWith('usd');
                        return this.renderField(fieldName, value, isCurrency);
                    }).join('')}
                </div>
            </div>

            ${!isRefund && freightBills.length > 0 ? `
                <div class="claim-section">
                    <h3 class="section-title">Freight Bills (${freightBills.length})</h3>
                    <div class="freight-bills-list">
                        ${this.renderFreightBills(freightBills)}
                    </div>
                </div>
            ` : ''}
        `;
    }

    renderField(label, value, isCurrency = false) {
        const displayValue = value !== null && value !== undefined && value !== '' 
            ? (isCurrency ? this.formatCurrency(value) : value) 
            : '-';
        
        return `
            <div class="claim-field">
                <div class="claim-field-label">${label}</div>
                <div class="claim-field-value ${isCurrency ? 'currency' : ''}">${this.escapeHtml(String(displayValue))}</div>
            </div>
        `;
    }

    formatCurrency(value) {
        if (value === null || value === undefined || value === '') return '-';
        const numValue = parseFloat(value);
        if (isNaN(numValue)) return value;
        return new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: 'USD',
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }).format(numValue);
    }

    renderFreightBills(freightBills) {
        return freightBills.map((bill, index) => {
            const billFields = Object.keys(bill);
            const proNumber = bill.pro_number || bill.PRO || bill.Pro || 'N/A';
            
            return `
                <div class="freight-bill-item">
                    <div class="freight-bill-header" data-index="${index}">
                        <div class="freight-bill-pro">PRO: ${this.escapeHtml(proNumber)}</div>
                        <i class="pi pi-chevron-down freight-bill-toggle"></i>
                    </div>
                    <div class="freight-bill-details" data-index="${index}">
                        <div class="claim-grid">
                            ${billFields.map(fieldName => {
                                const value = bill[fieldName];
                                const isCurrency = fieldName.toLowerCase().includes('amt') || 
                                                  fieldName.toLowerCase().includes('amount') || 
                                                  fieldName.toLowerCase().endsWith('usd');
                                return this.renderField(fieldName, value, isCurrency);
                            }).join('')}
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    }

    attachFreightBillToggles() {
        const headers = document.querySelectorAll('.freight-bill-header');
        headers.forEach(header => {
            header.addEventListener('click', () => {
                const index = header.dataset.index;
                const details = document.querySelector(`.freight-bill-details[data-index="${index}"]`);
                const toggle = header.querySelector('.freight-bill-toggle');
                
                if (details && toggle) {
                    details.classList.toggle('expanded');
                    toggle.classList.toggle('expanded');
                }
            });
        });
    }

    closeClaimDetailsModal() {
        const modal = document.getElementById('claim-details-modal');
        if (modal) {
            modal.classList.add('hidden');
        }
    }
}

window.batchProLookupWidget = new BatchProLookupWidget();