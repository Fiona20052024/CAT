# RP/FYP Portal

The portal supports student proposal submission, shared staff login for administrators, coordinators, and supervisors, program scoped proposal review, supervisor assignment, and project progress tracking.

## Start the application

1. From the project folder, run `npm install`.
2. Copy `.env.example` to `.env` and set the MySQL connection values for the `fyp` database. Keep `.env` private.
3. Run `npm run migrate`. This adds portal tables and keeps the existing FYP tables and records.
4. Run `npm run create-admin` once. It creates the first global administrator and prints a generated one-time password. Save that password; it is not stored in the project files.
5. Run `npm start`, then open `http://localhost:5000`.

## Administrator setup

1. Go to `/staff/signin` and log in with the credentials printed by `npm run create-admin`.
2. Open **Programs & Staff**. Create the institution's real program options using the codes and names used by RP Musanze.
3. In the same page, create a supervisor and coordinator for each program. Give each person their temporary password privately.
4. Students can sign up and select a program, but program selection is optional at sign-up and proposal submission. Coordinators see unrouted proposals and link each one to their program when reviewing it.
5. Student submissions are saved as pending proposals with the program, student, project name, problems, solutions, and abstract, then appear in that program coordinator's proposal queue. Coordinators can mark them Under Review, Approved, or Rejected and give feedback. Students see the decision and feedback on **My Proposals**.
6. Assign a supervisor to each approved project from its review page.

## Staff and student use

- Every staff member uses `/staff/signin`. The account role sends them to the correct page: admin to `/admin`, coordinator to `/coordinator`, supervisor to `/supervisor`.
- Supervisors see only projects assigned to them. They can message students, view and download uploaded documents, and record progress. Dissertation and source code are submitted during development; when work is completed, the proposal details and uploaded files are copied into the completed `project` repository record.
- Students create an account at `/signup`, then use registration number and password at `/signin`. They should search the completed-project repository before submitting a proposal.
- After assignment, students and supervisors can exchange messages and project documents. Students can see proposal status and reviewer feedback from their dashboard and proposal list.

## Local database notes

The existing FYP tables remain in place. The portal adds tables for student program membership, proposals, staff users, project assignments, messages, documents, and progress. There is one staff login table named `user` for all staff roles (`admin`, `supervisor`, and `coordinator`); the unused legacy `staff_accounts` table has been removed. The other portal tables hold separate workflow records needed for program membership, review, supervisor assignment, messages, documents, and progress. Do not manually insert plaintext passwords.

File uploads are stored in `private_uploads/`, outside the public static directory. Dissertation files may be PDF or DOCX; source code must be ZIP. Each upload is limited to 25 MB.
