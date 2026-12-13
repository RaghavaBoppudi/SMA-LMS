# Upload test files

Use these to test submitting from the UI to Supabase Storage.

## Should upload

| File | What it checks |
|---|---|
| `good/linear_regression.ipynb` | Notebook is valid JSON; the grader sees the cells and outputs |
| `good/gradient_descent.py` | Plain UTF-8 text; grader sees the code |
| `good/top_customers.sql` | Plain text |
| `good/housing.csv` | Plain text |
| `good/week4_report.pdf` | Real PDF header; grader sees it inline |
| `good/project.zip` | Zip with 3 files; grader sees the file list |

## Should be refused

| File | Refused because |
|---|---|
| `bad/setup.exe` | Programs are never accepted (in the browser and on the server) |
| `bad/not_really.pdf` | Named .pdf, but isn't a PDF |
| `bad/broken_notebook.ipynb` | Not valid JSON |
| `bad/latin1_script.py` | Not UTF-8 text |
| `bad/nested_archive.zip` | A zip inside a zip |
| `bad/unsafe_paths.zip` | A path that climbs out of the folder (`../`) |
| `bad/empty.py` | Empty file |
| `bad/too_big.ipynb` | Over the 20 MB limit. Make it first: `node test-files/make-big-file.mjs` |

## Steps

1. As an instructor, create an assignment on a course. Under **Accepted files**,
   pick **Any type** to test everything, or pick specific types to also see the
   wrong-type message.
2. As an enrolled student, open the assignment and drop the files in.
   - Wrong type, programs, empty and too-big files are flagged before upload.
   - The rest upload straight to Storage. The server then reads the bytes and
     rejects fakes (not_really.pdf, broken notebook, bad zips). A rejected upload
     leaves your earlier submission unchanged.
3. In Supabase > Storage > `submissions`, the accepted files appear under
   `<course>/<assignment>/<student>/v<n>/`.
4. As the grader, open the submission: notebooks, code, PDF and zip listing
   show in the preview.
