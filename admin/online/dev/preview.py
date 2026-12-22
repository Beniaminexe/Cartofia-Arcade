"""Loopback-only, disposable dashboard fixture. No production credentials or controller."""
from pathlib import Path
import os
import sys
import time
import sqlite3
import json
from datetime import datetime, timezone, timedelta
from tempfile import TemporaryDirectory
from werkzeug.serving import make_server

roles = {
    "stefan": ["cartofia_owner"],
    "andrei": ["cartofia_global_admin"],
    "alex": ["cartofia_forum_moderator"],
    "ioana": ["cartofia_user_moderator"],
    "luca": ["cartofia_minecraft_moderator"],
    "sofia": ["cartofia_site_admin"],
    "david": ["cartofia_arcade_admin"],
    "elena": ["cartofia_user_admin", "cartofia_archive_moderator"],
    "noah": ["cartofia_minecraft_admin"],
    "riley": ["authentik Admins", "minecraft_admin", "cartofia_owner"],
}

with TemporaryDirectory() as tmp:
    os.environ.update(RUMMY_DEV_DATA_DIR=tmp, MC_WORLD_MUTATIONS="1")
    from local_auth import local_auth, serve
    local_auth(roles)
    dispatch = serve.make_app()
    import api_server as api
    import admin_identity
    from admin_online import Visit
    from profile_routes import _ensure_profile
    from auth_routes import _write_session, _session_row_from_tokens
    admin_identity.OWNER_FILE = Path(tmp)/"owner"
    admin_identity.OWNER_FILE.write_text("rummy-dev:stefan")
    now = time.time()
    def stamp(minutes):
        return (datetime.now(timezone.utc)-timedelta(minutes=minutes)).isoformat()
    people = ["Stefan", "Mira", "Andrei", "Alex", "Ioana", "Luca", "Sofia", "David", "Elena", "Noah"]
    pages = ["/admin/", "/arcade/rummy/", "/minecraft/", "/arcade/chess/", "/forum/", "/arcade/ludo/"]
    with sqlite3.connect(Path(tmp)/"profiles.db") as db:
        db.row_factory=sqlite3.Row
        for i,name in enumerate(people):
            uid = "rummy-dev:"+name.lower()
            claims = dict(sub=uid, preferred_username=name.lower(),name=name,groups=["member"])
            _ensure_profile(db,uid,claims)
            _write_session(db,_session_row_from_tokens({"expires_in":3600}, claims),"sandbox","127.0.0.1")
            if name == "Mira":
                for agent, minutes in [("Mozilla/5.0 (iPhone) Version/18 Mobile Safari/604.1",7),
                                       ("Mozilla/5.0 (Windows) Chrome/130.0 Edg/130.0",165)]:
                    row = _session_row_from_tokens({"expires_in":3600}, claims)
                    row.update(created_at=stamp(minutes+1300),last_used_at=stamp(minutes))
                    _write_session(db,row,agent,"127.0.0.1")
                db.execute("DELETE FROM sessions WHERE user_id=? AND user_agent='sandbox'", (uid,))
            db.execute("UPDATE profiles SET created_at=?,groups_json=?,last_seen_at=? WHERE user_id=?",
                       (stamp(1440*(i+1)), json.dumps(["member", *roles.get(name.lower(), [])]), stamp(i*12+1), uid))
            for game,n in zip(["chess","snake","blackjack","zuma","mahjong","brick-blitz"],[32,26,20,14,7,6]):
                db.execute("INSERT INTO arcade_player_stats(user_id,game,games_played,wins,total_playtime_seconds) VALUES(?,?,?,?,?)",(uid,game,n-i//2,(n-i)//2 if game in ('chess','blackjack') else 0,230*n))
            db.execute("INSERT INTO activity_log(user_id,event_type,metadata_json,created_at) VALUES(?,?,?,?)",(uid,["played_game","created_thread","unlocked_achievement"][i%3],"{}",stamp(70-i*6)))
            if i < len(pages):
                api._online_visitors[name] = Visit(uid if i<4 else None,now-345-i*345,now-8*i,pages[i],{pages[i]:now-i*8})
        for i,n in enumerate([4,3,5,3,2,1,3,1,3,5,6,9,7,10,8,11,7,4,6,4,6,8,10,6]):
            db.execute("INSERT INTO admin_presence VALUES(?,?)",(int(now//3600)-23+i,n))
        for a,t in [('publish','site'),('start','main'),('set pinned','thread #1')]:
            db.execute("INSERT INTO admin_audit(actor,action,target,outcome) VALUES('stefan',?,?,'success')",(a,t))
        db.execute("INSERT INTO forum_threads(author_id,title,body,created_at,updated_at,last_post_at,pinned) VALUES(?,?,?,?,?,?,1)",("rummy-dev:mira","Saturday game night","Who’s joining the next Rummy tournament?",stamp(90),stamp(90),stamp(90)))
        db.execute("INSERT INTO forum_threads(author_id,title,body,created_at,updated_at,last_post_at) VALUES(?,?,?,?,?,?)",("rummy-dev:alex","Show us your builds","Share your favourite Minecraft build here.",stamp(50),stamp(50),stamp(50)))
        db.commit()
        api._user_servers_db().close()
        for i,name in enumerate(["mira","andrei","alex"]):
            db.execute("INSERT INTO user_servers(user_id,slug,port,created_at,last_active_at) VALUES(?,?,?,?,?)",("rummy-dev:"+name,name,25600+i,stamp(14200+i*642),stamp(23+i*5)))
    with sqlite3.connect(api.ARCHIVE_DB_PATH) as archive:
        for i,name in enumerate(["Tournament rules.pdf","Town square.png","Arcade scores.csv"]):
            archive.execute("INSERT INTO archive_files(original_name,stored_name,size_bytes,uploaded_by,uploaded_at) VALUES(?,?,?,?,?)",(name,str(i),643027*(1+i),"Mira",stamp(130+i*25)))
    api._mc_controller=lambda *args,**kwargs: ({"running":True,"players":{"online":3,"max":20},"version":"Java 1.21.8"},None)
    def controller(method, path, **kwargs):
        if path=="/admin/health":
            return dict(services={
                "main":dict(state="active",players=dict(online=3,max=20,names=["Andrei","Mira"]),cpu=8.6,memory=2150000000,uptime=7890),
                "hub":dict(state="active",players=dict(online=0,max=20,names=[]),cpu=2.1,memory=958000000,uptime=10420),
                "public":dict(state="inactive"),
                "proxy":dict(state="active",cpu=0.4,memory=453000000,uptime=11433)},
                disk=dict(total=40*2**30,free=29*2**30)),None
        if path=="/servers":
            return {"servers":[dict(slug=s,port=25600+i,running=i==0,route_ready=True,players=dict(online=0,max=10,names=[]))
                               for i,s in enumerate(["mira","andrei","alex"])]},None
        return None,"Preview only"
    api._controller_server=controller
    import minecraft_links
    def player_bridge(*fields):
        if fields[0]=="directory":
            return "directory "+ ";".join(
                f"e12a31a0-9461-4ae2-9c51-bd0938ce575{i},1750000000000,{name},{int(i<2)},{int(i==1)}"
                for i,name in enumerate(("RiverOak","HubKeeper","SkyFox","LimeForge","Stonegate")))
        return {"pair":"pending SkyFox", "collect":"linked e12a31a0-9461-4ae2-9c51-bd0938ce5752 1750000000000 SkyFox",
                "verify":"verified", "sync":"synced", "kick":"kicked"}.get(fields[0])
    minecraft_links.send=player_bridge
    import minecraft_directory
    def operator_list(server,player,change):
        if change:
            return {"error":"Read-only preview"},409
        return {"name":player["name"],"worlds":[dict(world=key,enabled=i==0,native=i==0,managed=False,
            conflict=False,stale=False,revision="native" if i==0 else "none")
            for i,key in enumerate(["main","hub","public","personal-mira","personal-alex"])]},200
    minecraft_directory.operators=operator_list
    minecraft_directory.operator_overview=lambda *_: [
        dict(world=key,players=[dict(name=n,state=s) for n,s in entries])
        for key,entries in [
            ("main",[("HubKeeper","native"),("Mira","native"),("Stonegate","on_join")]),
            ("public",[("Mira","native"),("RiverOak","removing")]),
            ("hub",[("Andrei","native")]),
            ("personal-mira",[("Mira","native")]),
            ("personal-alex",[])]]
    import minecraft_monitor
    minecraft_monitor.main_access=lambda *args: ({"visitors":"spectator","grants":{"mira":"survival","andrei":"adventure"}},200)
    real_games=api.game_rooms
    def games():
        games=real_games()
        for slug,code,names in [("rummy","LIME",["Mira","Alex"]),("ludo","BLUE",["David","Sofia"])]:
            games[slug]["rooms"].append(dict(code=code,state="playing",preset="classic",spectators=1,
                seats=[dict(name=n,kind="human",connected=True) for n in names]))
        return games
    api.game_rooms=games
    if "--moderation" in sys.argv:
        # This optional role picker is only mounted inside the disposable loopback preview.
        import auth_routes
        from werkzeug.wrappers import Response
        auth_routes.SESSION_COOKIE_NAME = "cartofia_moderation_preview"
        with sqlite3.connect(Path(tmp)/"profiles.db") as db:
            db.execute("""INSERT INTO moderation_cases
                (subject,scope,kind,actor,issuer_rank,reason,created,expires,appeal,appealed)
                VALUES ('rummy-dev:mira','forum','mute','rummy-dev:alex',1,?,?,?,?,?)""",
                ("Repeated off-topic replies after a reminder.", int(now)-900, int(now)+2700,
                 "The thread moved while I was writing my reply.",int(now)-240))
            db.execute("""INSERT INTO moderation_cases
                (subject,scope,kind,actor,issuer_rank,reason,created)
                VALUES ('rummy-dev:david','user','report','rummy-dev:mira',0,?,?)""",
                ("I keep receiving unwanted game invitations.",int(now)-180))
        links = "".join(f'<a href="/__dev/login/{name}">{name}<small>' +
                        ' · '.join(role.removeprefix('cartofia_').replace('_',' ').title()
                                   for role in roles.get(name.lower(),['member'])) + '</small></a>'
                        for name in people)
        picker = f"""<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
        <title>Moderation sandbox · Cartofia</title><style>
        body{{background:#100d20;color:#faf8ff;font:16px/1.5 system-ui;margin:6vh auto;width:min(92%,650px)}}
        small{{display:block;color:#bba1ff}}a{{border:1px solid #ffffff18;border-radius:15px;background:#1b1731;
        color:white;text-decoration:none;padding:15px;font-weight:700}}a:hover{{border-color:#bba1ff}}
        main{{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(210px,1fr))}}</style>
        <small>CARTOFIA · LOCAL PREVIEW</small><h1>Moderation sandbox</h1>
        <p>Choose Stefan to review the queue or Mira to see an appeal. Return here to switch accounts.
        These players and cases are simulated. Restarting the preview clears all changes.</p><main>{links}</main>"""
        real_dispatch = dispatch

        def dispatch(environ, start_response):
            path = environ["PATH_INFO"]
            if path == "/__dev/roles":
                return Response(picker, mimetype="text/html", headers={"Cache-Control":"no-store"})(environ, start_response)
            if path.startswith("/__dev/login/"):
                player = path.split("/")[-1].lower()
                dest = "/admin/#moderation" if player in roles else "/account/#safety"

                def choose(status, headers, exc_info=None):
                    return start_response(status, [(k,dest if k.lower()=="location" else v)
                                                   for k,v in headers], exc_info)
                return real_dispatch(environ, choose)
            return real_dispatch(environ, start_response)
    with make_server("127.0.0.1",0,dispatch,threaded=True) as srv:
        print(f"Preview http://127.0.0.1:{srv.server_port}",flush=True)
        srv.serve_forever()
