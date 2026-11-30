# Requirements: Shift Handover Copilot

## Introduction

Operations teams that run 24x7 shifts (NOC, SRE, support) hand work to the next shift
through free-text notes. Those notes are easy to write and hard to act on: tickets are
scattered across lines, later updates contradict earlier ones, and the one P1 that matters
is buried. Shift Handover Copilot turns raw notes into a short, prioritised handover brief
that the incoming engineer can act on in under a minute.

Primary user: an on-call or incoming-shift engineer who reads the brief at the start of a shift.
Secondary user: the outgoing engineer who pastes notes and shares the brief.

All processing happens in the browser. No note content leaves the user's machine.

## Requirements

### Requirement 1: Parse free-text shift notes

**User story:** As an outgoing engineer, I want to paste my notes as I wrote them, so that I
do not have to learn a template.

#### Acceptance criteria

1. WHEN the user enters text THEN the system SHALL create one item per non-blank line.
2. WHEN a line starts with a valid 24-hour time THEN the system SHALL record it as the item time and remove it from the summary.
3. WHEN a line contains a ticket id (INC, CS, CASE, TKT, REQ, CHG) in any common spelling THEN the system SHALL normalise it to PREFIX-NUMBER.
4. WHEN a line contains P1 to P4 or SEV1 to SEV4 THEN the system SHALL record the severity.
5. WHEN a line contains a bracketed name, an @name or "by HH:MM" THEN the system SHALL record customer, owner and deadline respectively.
6. IF a line contains nothing recognisable THEN the system SHALL keep it as an FYI item and SHALL NOT fail.

### Requirement 2: Fold updates into one thread per ticket

**User story:** As an incoming engineer, I want one entry per ticket showing where it ended
up, so that I am not reading the same incident five times.

#### Acceptance criteria

1. WHEN several lines share a ticket id THEN the system SHALL group them into one thread in note order.
2. WHEN lines in a thread carry different severities THEN the system SHALL keep the most severe.
3. WHEN a later line changes the state of a ticket THEN the system SHALL use the latest line to decide the thread status.
4. WHEN a line says a ticket is not resolved, unresolved or reopened THEN the system SHALL treat it as open.

### Requirement 3: Prioritised brief

**User story:** As an incoming engineer, I want the most urgent items first, so that I know
what to do in the first five minutes.

#### Acceptance criteria

1. WHEN a thread is open and P1 or P2 THEN the system SHALL place it in "Act first".
2. WHEN a thread is open, lower severity, and needs action or has a deadline THEN the system SHALL place it in "Do this shift".
3. WHEN a thread is otherwise open THEN the system SHALL place it in "Keep an eye on".
4. WHEN a thread is resolved THEN the system SHALL place it in "Resolved".
5. WHEN a line has no ticket and no severity and is not a task THEN the system SHALL place it in "FYI".
6. The system SHALL place every thread in exactly one section.
7. WHEN threads share a section THEN the system SHALL order them by severity, then earliest deadline, then note order.
8. WHEN a current time is set and an open thread has a deadline within two hours (including across midnight) THEN the system SHALL flag it as due soon.
9. The system SHALL show a one-line headline with the number of open, P1, P2, need-action and resolved items.

### Requirement 4: Share the brief

**User story:** As an outgoing engineer, I want to paste the brief into Slack or a ticket.

#### Acceptance criteria

1. WHEN the user chooses "Copy Markdown" THEN the system SHALL copy GitHub-flavoured Markdown containing every open ticket.
2. WHEN the user chooses "Copy for Slack" THEN the system SHALL copy Slack-formatted text with no Markdown headings.
3. WHEN the user chooses "Download .md" THEN the system SHALL download the Markdown as a file.
4. WHILE there is nothing to hand over THEN the system SHALL disable the share actions.

### Requirement 5: Privacy and safety

#### Acceptance criteria

1. The system SHALL process notes entirely in the browser and SHALL NOT send them to any server.
2. The system SHALL render note text as plain text and SHALL NOT interpret it as HTML.
3. IF browser storage is unavailable THEN the system SHALL continue to work without saving.
4. The bundled sample shift SHALL contain only fictional customers, tickets and people.

### Requirement 6: Accessibility and design

#### Acceptance criteria

1. The system SHALL be fully usable with the keyboard and show visible focus.
2. The system SHALL NOT rely on colour alone: every severity and section has a text label.
3. WHEN the viewport is narrow THEN the system SHALL stack input and output vertically.
4. WHERE the user prefers reduced motion THEN the system SHALL avoid transitions.
