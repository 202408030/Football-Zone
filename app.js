
require('dotenv').config();

const express = require('express');
const db = require('./db');
const session = require('express-session');
const auth = require('./auth');

const app = express();
const PORT = process.env.PORT || 3000;

app.set('view engine', 'ejs');
app.use(express.static('public'));
app.use(express.urlencoded({ extended: true }));

// 로그인 세션 설정
app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        sameSite: 'lax',
        maxAge: 1000 * 60 * 60 * 24
    }
}));

app.use((req, res, next) => {
    res.locals.user = req.session.user || null;
    next();
});

app.use(auth);

// 메인 홈페이지
app.get('/', async (req, res) => {
    try {

        // 구단 정보 조회
        const [teams] = await db.query(
            'SELECT * FROM teams'
        );

        // 경기 정보 조회
        const [matches] = await db.query(`
            SELECT
                m.*,
                h.name AS home_team,
                a.name AS away_team,
                h.logo_url AS home_logo,
                a.logo_url AS away_logo,
                DATE_FORMAT(m.match_date, '%m/%d %H:%i') AS match_time
            FROM matches m
            JOIN teams h ON m.home_team_id = h.id
            JOIN teams a ON m.away_team_id = a.id
            ORDER BY m.match_date ASC
        `);

        // 예정된 경기
        const scheduled = matches.filter(
            match => match.status === 'scheduled'
        );

        // 종료된 경기
        const finished = matches.filter(
            match => match.status === 'finished'
        ).reverse();

        // 리그 순위 초기 설정
        const standings = teams.map(team => ({
            id: team.id,
            name: team.name,
            logo_url: team.logo_url,
            played: 0,
            won: 0,
            drawn: 0,
            lost: 0,
            gf: 0,
            ga: 0,
            gd: 0,
            points: 0
        }));

        // 경기 결과를 이용한 순위 계산
        finished.forEach(match => {

            const home = standings.find(
                team => team.id === match.home_team_id
            );

            const away = standings.find(
                team => team.id === match.away_team_id
            );

            if (!home || !away ||
                match.home_score === null ||
                match.away_score === null) return;

            home.played++;
            away.played++;

            home.gf += match.home_score;
            home.ga += match.away_score;

            away.gf += match.away_score;
            away.ga += match.home_score;

            if (match.home_score > match.away_score) {

                home.won++;
                away.lost++;
                home.points += 3;

            } else if (match.home_score < match.away_score) {

                away.won++;
                home.lost++;
                away.points += 3;

            } else {

                home.drawn++;
                away.drawn++;
                home.points++;
                away.points++;

            }

        });

        // 득실차 계산
        standings.forEach(team => {
            team.gd = team.gf - team.ga;
        });

        // 승점, 득실차, 득점 순으로 정렬
        standings.sort((a, b) =>
            b.points - a.points ||
            b.gd - a.gd ||
            b.gf - a.gf
        );

        // 홈페이지에 데이터 전달
        res.render('index', {
            teams: teams,
            scheduled: scheduled,
            finished: finished,
            standings: standings
        });

    } catch (error) {
        console.error(error);
        res.status(500).send('데이터베이스 오류');
    }
});

// 서버 실행
app.listen(PORT, () => {
    console.log(`서버 실행: http://localhost:${PORT}`);
});
