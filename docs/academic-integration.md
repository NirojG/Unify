# Academic integration

Unify's **My studies** feature currently implements an authenticated academic preview. It returns example course results, ECTS totals, rooms, and schedules. The dashboard and AI replies explicitly identify those examples and state that no university account is connected.

Academic questions such as “What is my next class?” and “Show my grades” use the PHP academic provider directly. They do not send study records to the general AI provider. The same reply can be read aloud through the existing opt-in voice interaction.

## Provider boundary

`server/academics.php` defines `UnifyAcademicProvider::overview(userId)`. The default preview provider implements the response contract. An unsupported provider configuration fails closed; it does not pretend to return real university data.

A real adapter requires an authorized institution API, documented authentication, approved scopes, and a verified mapping between the Unify account and the institution's student identity. Credentials must remain outside source control and the public document root. Request only the records needed by the signed-in user and keep academic records out of public community queries and general AI context.

Do not scrape university login pages, collect university passwords, guess private endpoints, or use one student's credentials as a shared account. Use the university-approved authorization flow. Account linking, access revocation, provider errors, and data retention need implementation and testing against that actual contract.

## Research references

The [Peppi consortium documents integration interfaces](https://www.peppi-konsortio.fi/integraatiot-ja-liitannaiset/). An institution's [Tuudo timetable guidance](https://help.jamk.fi/peppi/en/calendar/tuudos-calendar-functions/tuudo-timetable/) describes the relationship between enrollments, schedules, and locations. These references establish the integration direction; they do not grant Unify access to student records.

The app presents Unify's own study tools without competitor-comparison or partnership claims.
