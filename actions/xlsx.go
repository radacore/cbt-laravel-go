package actions

import (
	"archive/zip"
	"bytes"
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"strconv"
	"strings"
)

type XLSXSheet struct {
	Name string
	Rows [][]string
}

var ErrInvalidXLSX = errors.New("file harus berupa dokumen Excel (.xlsx) yang valid")

// ReadXLSXSheets parses all worksheets from an .xlsx byte slice using stdlib zip + xml.
func ReadXLSXSheets(data []byte) ([]XLSXSheet, error) {
	if len(data) < 4 || string(data[:2]) != "PK" {
		return nil, ErrInvalidXLSX
	}

	zr, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		return nil, ErrInvalidXLSX
	}

	files := make(map[string]*zip.File, len(zr.File))
	for _, f := range zr.File {
		files[strings.TrimPrefix(f.Name, "/")] = f
	}

	sharedStrings, _ := parseSharedStrings(files["xl/sharedStrings.xml"])
	sheetDefs, err := parseWorkbookSheetDefs(files["xl/workbook.xml"], files["xl/_rels/workbook.xml.rels"])
	if err != nil || len(sheetDefs) == 0 {
		if f, ok := files["xl/worksheets/sheet1.xml"]; ok {
			rows, rerr := parseWorksheetRows(f, sharedStrings)
			if rerr != nil {
				return nil, rerr
			}
			return []XLSXSheet{{Name: "Sheet1", Rows: rows}}, nil
		}
		return nil, ErrInvalidXLSX
	}

	result := make([]XLSXSheet, 0, len(sheetDefs))
	for _, def := range sheetDefs {
		f, ok := files[def.Path]
		if !ok {
			continue
		}
		rows, err := parseWorksheetRows(f, sharedStrings)
		if err != nil {
			return nil, fmt.Errorf("parse sheet %s: %w", def.Name, err)
		}
		result = append(result, XLSXSheet{Name: def.Name, Rows: rows})
	}
	if len(result) == 0 {
		return nil, ErrInvalidXLSX
	}
	return result, nil
}

type sheetDef struct {
	Name string
	Path string
}

func parseSharedStrings(f *zip.File) ([]string, error) {
	if f == nil {
		return nil, nil
	}
	rc, err := f.Open()
	if err != nil {
		return nil, err
	}
	defer rc.Close()

	type rElem struct {
		T string `xml:"t"`
	}
	type siElem struct {
		T string  `xml:"t"`
		R []rElem `xml:"r"`
	}
	type sst struct {
		SI []siElem `xml:"si"`
	}

	var doc sst
	if err := xml.NewDecoder(rc).Decode(&doc); err != nil {
		return nil, err
	}
	out := make([]string, len(doc.SI))
	for i, si := range doc.SI {
		if len(si.R) > 0 {
			var b strings.Builder
			for _, r := range si.R {
				b.WriteString(r.T)
			}
			out[i] = b.String()
		} else {
			out[i] = si.T
		}
	}
	return out, nil
}

func parseWorkbookSheetDefs(wbFile, relsFile *zip.File) ([]sheetDef, error) {
	if wbFile == nil {
		return nil, ErrInvalidXLSX
	}
	relMap := map[string]string{}
	if relsFile != nil {
		if rc, err := relsFile.Open(); err == nil {
			type rel struct {
				ID     string `xml:"Id,attr"`
				Target string `xml:"Target,attr"`
			}
			type rels struct {
				Items []rel `xml:"Relationship"`
			}
			var rdoc rels
			if xml.NewDecoder(rc).Decode(&rdoc) == nil {
				for _, item := range rdoc.Items {
					target := strings.TrimPrefix(item.Target, "/")
					if !strings.HasPrefix(target, "xl/") {
						target = "xl/" + target
					}
					relMap[item.ID] = target
				}
			}
			_ = rc.Close()
		}
	}

	rc, err := wbFile.Open()
	if err != nil {
		return nil, err
	}
	defer rc.Close()

	type wbSheet struct {
		Name string `xml:"name,attr"`
		RID  string `xml:"id,attr"`
	}
	type workbook struct {
		Sheets []wbSheet `xml:"sheets>sheet"`
	}

	var wb workbook
	if err := xml.NewDecoder(rc).Decode(&wb); err != nil {
		return nil, err
	}
	out := make([]sheetDef, 0, len(wb.Sheets))
	for i, s := range wb.Sheets {
		p := relMap[s.RID]
		if p == "" {
			p = fmt.Sprintf("xl/worksheets/sheet%d.xml", i+1)
		}
		out = append(out, sheetDef{Name: s.Name, Path: p})
	}
	return out, nil
}

func parseWorksheetRows(f *zip.File, shared []string) ([][]string, error) {
	rc, err := f.Open()
	if err != nil {
		return nil, err
	}
	defer rc.Close()

	type inlineStr struct {
		T string `xml:"t"`
		R []struct {
			T string `xml:"t"`
		} `xml:"r"`
	}
	type cell struct {
		Ref  string    `xml:"r,attr"`
		Type string    `xml:"t,attr"`
		V    string    `xml:"v"`
		IS   inlineStr `xml:"is"`
	}
	type row struct {
		Cells []cell `xml:"c"`
	}
	type sheetData struct {
		Rows []row `xml:"sheetData>row"`
	}

	var sd sheetData
	if err := xml.NewDecoder(rc).Decode(&sd); err != nil && !errors.Is(err, io.EOF) {
		return nil, err
	}

	result := make([][]string, 0, len(sd.Rows))
	for _, r := range sd.Rows {
		maxCol := 0
		vals := make(map[int]string, len(r.Cells))
		nextCol := 0
		for _, c := range r.Cells {
			col := nextCol
			if idx := colIndexFromRef(c.Ref); idx >= 0 {
				col = idx
			}
			nextCol = col + 1
			if col+1 > maxCol {
				maxCol = col + 1
			}

			var v string
			switch c.Type {
			case "s":
				if idx, err := strconv.Atoi(strings.TrimSpace(c.V)); err == nil && idx >= 0 && idx < len(shared) {
					v = shared[idx]
				}
			case "inlineStr":
				if len(c.IS.R) > 0 {
					var b strings.Builder
					for _, seg := range c.IS.R {
						b.WriteString(seg.T)
					}
					v = b.String()
				} else {
					v = c.IS.T
				}
			case "b":
				if strings.TrimSpace(c.V) == "1" {
					v = "TRUE"
				} else {
					v = "FALSE"
				}
			default:
				v = c.V
			}
			vals[col] = strings.TrimSpace(v)
		}
		line := make([]string, maxCol)
		for col, v := range vals {
			line[col] = v
		}
		result = append(result, line)
	}
	return result, nil
}

func colIndexFromRef(ref string) int {
	if ref == "" {
		return -1
	}
	col := 0
	found := false
	for i := 0; i < len(ref); i++ {
		ch := ref[i]
		if ch >= 'A' && ch <= 'Z' {
			found = true
			col = col*26 + int(ch-'A'+1)
		} else if ch >= 'a' && ch <= 'z' {
			found = true
			col = col*26 + int(ch-'a'+1)
		} else {
			break
		}
	}
	if !found {
		return -1
	}
	return col - 1
}

func colLetters(idx int) string {
	var out []byte
	n := idx + 1
	for n > 0 {
		n--
		out = append([]byte{byte('A' + (n % 26))}, out...)
		n /= 26
	}
	return string(out)
}

func xmlEscape(s string) string {
	var b bytes.Buffer
	_ = xml.EscapeText(&b, []byte(s))
	return b.String()
}

// BuildXLSX generates a standards-compliant OOXML .xlsx workbook with one or more sheets.
func BuildXLSX(sheets []XLSXSheet) ([]byte, error) {
	if len(sheets) == 0 {
		sheets = []XLSXSheet{{Name: "Sheet1"}}
	}

	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)

	writePart := func(name, content string) error {
		w, err := zw.Create(name)
		if err != nil {
			return err
		}
		_, err = io.WriteString(w, content)
		return err
	}

	var ctOverrides strings.Builder
	var wbSheets strings.Builder
	var wbRels strings.Builder
	for i, s := range sheets {
		n := i + 1
		sheetName := s.Name
		if sheetName == "" {
			sheetName = fmt.Sprintf("Sheet%d", n)
		}
		if len(sheetName) > 31 {
			sheetName = sheetName[:31]
		}
		ctOverrides.WriteString(fmt.Sprintf(`<Override PartName="/xl/worksheets/sheet%d.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`, n))
		wbSheets.WriteString(fmt.Sprintf(`<sheet name="%s" sheetId="%d" r:id="rId%d"/>`, xmlEscape(sheetName), n, n))
		wbRels.WriteString(fmt.Sprintf(`<Relationship Id="rId%d" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet%d.xml"/>`, n, n))
	}

	contentTypes := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` + ctOverrides.String() + `</Types>`

	rootRels := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`

	workbook := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>` + wbSheets.String() + `</sheets>
</workbook>`

	workbookRels := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
		wbRels.String() +
		fmt.Sprintf(`<Relationship Id="rId%d" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`, len(sheets)+1) +
		`</Relationships>`

	styles := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0E4D45"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="2">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
  </cellXfs>
</styleSheet>`

	for name, body := range map[string]string{
		"[Content_Types].xml":        contentTypes,
		"_rels/.rels":                rootRels,
		"xl/workbook.xml":            workbook,
		"xl/_rels/workbook.xml.rels": workbookRels,
		"xl/styles.xml":              styles,
	} {
		if err := writePart(name, body); err != nil {
			return nil, err
		}
	}

	for idx, s := range sheets {
		var sb strings.Builder
		sb.WriteString(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`)
		sb.WriteString(`<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>`)
		for rIdx, row := range s.Rows {
			rowNum := rIdx + 1
			sb.WriteString(fmt.Sprintf(`<row r="%d">`, rowNum))
			for cIdx, val := range row {
				ref := fmt.Sprintf("%s%d", colLetters(cIdx), rowNum)
				styleAttr := ""
				if rIdx == 0 {
					styleAttr = ` s="1"`
				}
				sb.WriteString(fmt.Sprintf(`<c r="%s" t="inlineStr"%s><is><t>%s</t></is></c>`, ref, styleAttr, xmlEscape(val)))
			}
			sb.WriteString(`</row>`)
		}
		sb.WriteString(`</sheetData></worksheet>`)
		if err := writePart(fmt.Sprintf("xl/worksheets/sheet%d.xml", idx+1), sb.String()); err != nil {
			return nil, err
		}
	}

	if err := zw.Close(); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}
