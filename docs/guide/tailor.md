# Step 9: Tailor a resume

## What to do

1. On the **Board**, open a job.
2. Choose the **Resume and letter** tab.
3. Pick one:
   - **Cover letter:** a letter of three or four paragraphs.
   - **Tailoring notes:** resume bullets and keywords to consider.
   - **Tailor resume:** the AI picks and rewords the bullets that fit this job.
4. For a letter or notes, you can add an angle to stress. Press **Generate**. For a resume, press **Tailor**.
5. Read it carefully. Check every claim before you send it.
6. Download it.

![Resume and letter tab of a job, with Cover letter, Tailoring notes and Tailor resume to choose from](../screenshots/resume-and-letter--desktop.png)

## What you should see

- A letter or notes appear as they're written, and you can edit them. Copy them, save them as text, or print to PDF. A cover letter also downloads as a Word file.
- A tailored resume shows your text before and after. Press **Download tailored resume .docx**.

The Word files use a single column and real list markup, so applicant tracking systems can read them.

A styled PDF resume is in beta. Turn it on in **Settings > Export Style**. It needs a browser on the server, so it works only when you host Deckhand yourself with `ENABLE_PLAYWRIGHT_FALLBACK=true`.

## If it fails

- **"Add your experience first":** fill in **Settings > Experience**, or [add your resume](resume.md).
- **A limit message:** one signed-in session can generate 20 cover letters and tailoring notes an hour. Wait, or change `GENERATE_RATE_LIMIT`.
- **Tailoring timed out:** try again.
- **The job description is thin:** press **Edit** on the job and paste the description into **Notes**.

That's the whole path. For the rest, see the [documentation home](../index.md).
