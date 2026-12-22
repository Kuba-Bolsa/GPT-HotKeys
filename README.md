# Model Switcher 0.3.3 — wersja testowa Safari Web Extension

## Instalacja tymczasowa
1. Safari > Ustawienia > Zaawansowane: włącz funkcje dla deweloperów.
2. Safari > Ustawienia > Deweloper: wybierz „Add Temporary Extension…” (jeśli ta opcja jest dostępna w Twojej wersji Safari).
3. Wskaż ZIP z manifest.json w głównym katalogu lub rozpakuj ZIP i wskaż otrzymany katalog.
4. Włącz rozszerzenie i udziel mu dostępu tylko do chatgpt.com. Odśwież stronę.

Apple: https://developer.apple.com/documentation/safariservices/running-your-safari-web-extension
Jeśli Safari nie oferuje tej funkcji, można opakować rozpakowany katalog narzędziem Xcode:
```sh
xcrun safari-web-extension-converter /pełna/ścieżka/do/ModelSwitcher --macos-only
```
W Xcode wybierz swój zespół deweloperski, skonfiguruj podpisanie aplikacji oraz rozszerzenia, uruchom aplikację macOS i włącz rozszerzenie w Safari. Paczka nie zawiera podpisanej aplikacji .app.

## Test na ChatGPT
1. Po aktualizacji włącz rozszerzenie i zaakceptuj ewentualną prośbę Safari o uprawnienie scripting. Odśwież chatgpt.com.
2. Poczekaj na załadowanie selektora, a następnie otwórz panel. Oczekiwany status: Scan complete; katalog opisany jako React.
3. Na koncie z przesłanego logu oczekiwane było 15 pozycji i 70 dostępnych konfiguracji (liczba może się zmienić wraz z ofertą, kontem lub rozmową). W Diagnostics zobaczysz source, count, configurations i durationMs.
4. Sprawdź stronę główną, otwartą rozmowę, projekt i Rescan models. Menu nie powinno być otwierane przez skanowanie. Nie trzeba przerywać pisania ani zmieniać fokusu.
5. Ustaw skróty dla GPT-6.2 Sol / medium i GPT-6.3 Astra / high. Wróć do strony i przetestuj oba. Nie wysyłaj wiadomości, dopóki nie potwierdzisz wyniku.

## 0.3.3 — automatyczny fallback skrótu
- Podstawowa ścieżka React działa jak w 0.3.2: przy potwierdzonym wyborze nie wykonuje żadnej dodatkowej operacji DOM.
- Błąd lub niezgodność zatwierdzonego wyboru uruchamia jedną próbę szybkiego adaptera DOM z 0.2.2. Najpierw odczytuje zaznaczony wiersz i poziom; jeśli cel już jest wybrany, nie ponawia wyboru. Używa tylko jednoznacznego, dostępnego wiersza i potwierdzonego zakresu suwaka.
- Gdy odczyt React jest niedostępny, korzysta z ostatniego katalogu i wymaga zgodności nazwy modelu, poziomu, pozycji, zakresu i etykiety. Po zamknięciu ponownie otwiera selektor, weryfikuje pełny stan i zamyka menu. To potwierdzenie UI, nie niezależne potwierdzenie zapisu na serwerze. Jeśli dostępny odczyt React wskazuje inny model po zmianie, zgłasza błąd.
- Nie wykonuje fallbacku po zmianie strony, utracie fokusu, ręcznej interakcji ani timeoutie niezakończonego callbacku. Przy braku odpowiedzi czeka do wygaśnięcia żądania React. Blokada skrótu obowiązuje do końca weryfikacji.
- Diagnostyka lastShortcut: mode = direct React / DOM fallback, directError, directMs, fallback.stage i fallback.verification (committed React / reopened DOM). Udany fallback nie wyświetla błędu; nieudany wyświetla komunikat.
- Skanowanie nadal korzysta z React i zachowuje ostatni katalog. Fallback dotyczy przełączania z istniejącego katalogu, nie wykrywania nowych modeli. Nie dodano uprawnień.
- Test regresji: node tests/test_direct_shortcut.cjs. Symulowane awarie React i DOM, brak zbędnych zmian po udanym wyborze oraz blokada w nieaktualnym kontekście.

## 0.3.2 — ścieżka w głębokim drzewie React
- Log 0.3.1 wykazał ancestor limit przed pierwszym callbackiem. Zamiast rozwijać wszystkie powiązania alternate/return, zbieramy wskazówki tylko z dwóch liniowych łańcuchów return (host i alternate). Następnie znajdujemy dokładny host w root.current po child/sibling. W razie brakujących wskazówek wykonujemy ograniczone czasowo wyszukiwanie w aktualnym drzewie, bez odczytu props innych komponentów.
- Diagnostyka zawiera returnChainDepths, resolver (hinted lub mounted search), visitedFibers oraz fiberPathDepth. Jeśli w preflight struktura nie jest dostępna, błąd pojawia się po około 500 ms zamiast czekania 4,5 s. Limit oczekiwania na aktualizację po callbacku nie zmienił się.
- Test regresji obejmuje ponad 380 poziomów i naprzemienne korzenie, a także brakującego przodka w łańcuchu return. Nie zmieniono skanowania, wywołań callbacków ani uprawnień. Skuteczność w rzeczywistej stronie wymaga testu.

## 0.3.1 — aktualne callbacki React
- W 0.3.0 mechanizm wybierał gałąź na podstawie return i alternate host Fiber. W React współdzielony host może mieć return wskazujący poprzednie drzewo, co potencjalnie tłumaczy naprzemienne powodzenie i błąd select model.
- Nowa metoda odtwarza ścieżkę od root.current po child/sibling, ograniczoną do przodków widocznego przycisku i ich alternate. Callbacki i stan odczytuje wyłącznie z tej ścieżki. Jeśli nie można jej potwierdzić, nie wywołuje callbacku; nie ma automatycznego fallbacku DOM.
- Diagnostyka lastShortcut zawiera lookup, trace (wywołania i powroty callbacków) i observations (maks. 12 różnych stanów UI), w tym staleReturnLinks (rozbieżności return z aktualną ścieżką), targetRowSelected i targetPowerCount. Bez zapisywania treści rozmów.
- Test regresji odtwarza naprzemienne drzewa, współdzielony host, nieaktualny return i expando wskazujące alternate; rzeczywisty Safari wymaga potwierdzenia przyczyny i skuteczności poprawki. Skaner nie został zmieniony.

## 0.3.0 — bezpośrednia zmiana modelu przez React
- Tryb bez klikania używa tej samej komunikacji z główną ramką i tych samych uprawnień co skanowanie React. Pobiera aktualne wiersze i opcje rozumowania; respektuje flagi disabled/isAvailable. Nie otwiera menu ani nie maskuje strony.
- Wywołuje istniejące callbacki UI: onSelect wiersza (jeśli zmieniamy model), onSelectPower, onCommitPower z oryginalnymi obiektami opcji (jeśli zmieniamy wysiłek), a na końcu onSelectComplete. Sam podgląd nie jest uznawany za zapis wyboru.
- Weryfikuje aktualny selectedModel (versionId, slug, thinkingEffort) oraz wybrany wiersz, powerSelection i atrybut przycisku. Jeśli cel jest już wybrany, nie wywołuje callbacków.
- Oczekiwanie na faktyczną aktualizację stanu odbywa się w odstępach 16 ms, bez stałej pauzy; limit operacji w świecie strony to 4,5 s. Zmiana adresu, utrata fokusu lub niedostępność opcji przerywa operację. Nie próbuje automatycznie odtworzyć operacji przez DOM, ponieważ aplikacja mogła już częściowo zmienić wybór. Wtedy sprawdź bieżący model.
- Odczyt katalogu pozostaje bez zmian. Poprzedni mechanizm skrótu (applyDOM) i skaner DOM (scanDOM) pozostają w kodzie, ale nie są wywoływane w normalnym trybie.
- W lastShortcut zobaczysz mode: direct React, stage oraz pageMs, timings, state, changed i durationMs. stage: complete oznacza potwierdzenie zatwierdzonego wyboru w bieżącym stanie aplikacji, nie niezależne potwierdzenie po stronie serwera.
- Testy: node tests/test_direct_picker.cjs i node tests/test_direct_shortcut.cjs. W Safari potwierdzono ręcznym testem działania callbacków zapis poziomu 6.2 Sol Wysoki, również po odświeżeniu. Pełny skrót, zmiana między modelami, obsługa starszych modeli i szybkość wymagają dalszego testu na rzeczywistej stronie. Callbacki i struktury React są niepubliczne i mogą się zmienić.

## 0.2.2 — szybsze skróty DOM (mechanizm historyczny)
- Skróty z katalogiem React używają szybkiego profilu DOM: odpytywanie co 16 ms zamiast 65 ms, stabilizacja 32 ms zamiast 220 ms i brak stałej pauzy 180 ms po wyborze modelu. Czekają na rzeczywistą zmianę widoku lub zaznaczenia. Jeśli zaawansowany widok nadal jest otwarty, dodatkowo czekają na stabilne zaznaczenie.
- Ponownie wykorzystujemy zweryfikowany stan po wyborze modelu, jeśli nadal jest aktualny. Po dojściu do docelowej pozycji potwierdzamy jej tożsamość w DOM, a po zamknięciu menu potwierdzamy wybór przez React. Nie zmieniamy sposobu przełączania ani nie wywołujemy callbacków aplikacji.
- Jeśli React potwierdza, że model i poziom są już wybrane, nie otwieramy menu ani nie maskujemy strony.
- Konserwatywny profil 65/220/180 ms pozostaje w kodzie dla starego skanera, skrótów z katalogiem DOM oraz przywracania po błędzie.
- Po wykonaniu skrótu otwórz panel i skopiuj Scan diagnostics. W dodatkowym obiekcie lastShortcut zobaczysz preflightMs (kontrola React przed operacją), openMs, chooseMs, reasoningMs, closeMs, visibleMs (czas od wywołania do zamknięcia menu/odsłonięcia selektora), verifyMs (kontrola React po operacji), durationMs (całość). To dane ostatniego skrótu w pamięci bieżącej karty; nie są zapisywane do katalogu.
- Testy regresji: `node tests/test_fast_picker.cjs` i `node tests/test_fast_shortcut.cjs`. Czas z testu odtwarzanego DOM nie jest wynikiem z Safari; skrócona stabilizacja wymaga testu rzeczywistej strony.

## 0.2.1 — diagnostyka i ponowne skanowanie
- Panel odczytuje stan bieżącego skanu bezpośrednio z aktywnej karty co 400 ms, gdy skan trwa. Nie zależy od tego, czy zmieniła się wartość statusu w storage.local.
- Każde nowe skanowanie otrzymuje scanId; każda kolejna próba tworzy nowy obiekt diagnostyczny. Po udanym odczycie nie ma błędu z wcześniejszej próby.
- Jeżeli model picker nie zostanie znaleziony, log zawiera pickerCounts: liczby kontenerów, przycisków pasujących do podstawowego/zapasowego selektora oraz widocznych przycisków. Nie odczytuje dodatkowych danych strony.
- Ponawianie jest ograniczone czasowo; jeśli karta się nie komunikuje, panel pokazuje błąd zamiast niekończącego się Reading models. Nie usuwamy poprzedniego poprawnego katalogu ani skrótów.
- Testy regresji: `node tests/test_react_scan.cjs` i `node tests/test_popup_scan.cjs`.
- Bez zmian w logice wyboru modelu i w wyłączonym skanerze DOM.

## 0.2.0 — nowy katalog
- Skaner odczytuje wyłącznie modelListConfig.options oraz models.versionOptions, za pośrednictwem scripting.executeScript z world MAIN. Odczyt jest ograniczony do tego samego hosta i głównej ramki. Nie wywołuje funkcji aplikacji, nie otwiera menu, nie zmienia modelu i nie odczytuje treści rozmów ani danych logowania.
- Wykrywa warianty i poziomy z UI, w tym zagnieżdżoną grupę starszych modeli; respektuje flagi disabled/isAvailable. Do storage.local trafiają jedynie identyfikatory, etykiety, pozycje i dostępność. Nie kopiuje całego obiektu models, SVG ani konfiguracji serwera.
- Nowe skróty zapisują versionId (modelId), slug (modelSlug) i thinkingEffort. Stare skróty pozostają w pamięci, są rozwiązywane według dawnego modelu i effort, a duplikaty tylko przy zgodnej pozycji, zakresie oraz opisie. Panel przenosi jednoznaczne stare skróty do nowego formatu; niejednoznaczne pozostawia bez zmian do ponownego przypisania.
- Ponawianie odczytu do około 20 s przy niezaładowanym selektorze. Jeśli MAIN nie działa, pojawi się błąd w diagnostyce; poprzedni katalog zostanie zachowany. Skan na pierwszym wejściu, zmianie adresu i ręcznym żądaniu. Brak automatycznego fallbacku DOM.
- Funkcje poprzedniego skanera DOM (queueDOMScan, scanDOM i mechanizmy pomocnicze) pozostają w kodzie. Normalna ścieżka nie wywołuje ich. Mechanizm przywracania wyboru po przerwanym skrócie pozostaje aktywny.
- Samo przełączanie skrótem nadal korzysta z istniejącego adaptera UI i maskowania, a nowa tożsamość modelu/poziomu jest sprawdzana na podstawie aktualnego katalogu i wybranego modelu React. Obsługa zagnieżdżonych menu przy wybieraniu starszych modeli nie jest jeszcze zweryfikowana; skanowanie je wykrywa, ale skrót może zgłosić niedostępność. Nie wywołujemy nieudokumentowanych callbacków React.
- Service tier (Standard/Fast) nie jest konfigurowany przez rozszerzenie.
- React Fiber jest niepubliczną strukturą, może zmienić się po aktualizacji aplikacji. Rzeczywista zgodność Safari wymaga testu na macOS. W razie problemu prześlij status i Scan diagnostics, nie pełne dane React.
- Testy jednostkowe: uruchom w katalogu rozszerzenia `for f in tests/*.cjs; do node "$f" || exit; done`. Test integracyjny legacy: `python tests/test_picker.py` (wymaga Playwright i działającego Chromium).

## Kod historyczny (0.1.6) — skanowanie DOM, nieużywane w 0.2.0

Poniższe sekcje dokumentują zachowany mechanizm, nie aktualny tryb skanowania.

### Widoki selektora (0.1.6)
W zintegrowanym selektorze odczytujemy stan początkowy w widoku simple, przechodzimy przez data-model-picker-view-toggle do widoku advanced i dopiero wtedy skanujemy wiersze z data-model-picker-list. Przed zmianą rozumowania wracamy do widoku simple. Ukryte w DOM elementy z inert nie są aktywowane. Odczyt stanu nie wymaga usuwania blokad. Test regresji dwóch widoków: `node tests/test_merged_picker.cjs`.

## Powtarzające się identyfikatory rozumowania (0.1.6)
Katalog zapisuje effort, pozycję value, zakres min/max, etykietę statusu oraz opis z nagłówka selektora. Dwa różne poziomy mogą mieć taki sam effort. Skrót dla powtarzającego się identyfikatora wymaga dokładnego dopasowania zapisanej pozycji i opisu; jeśli interfejs zmieni te dane, należy ponownie przypisać skrót. Stare skróty opierające się jedynie na effort działają, jeśli jest unikalny. W diagnostyce widoczny jest postęp skanowania każdego modelu i odczytane poziomy. Test: `node tests/test_levels.cjs`.

## Zapisywanie katalogu w Safari (0.1.6)
Skanowanie nie zapisuje postępu do storage.local z content scriptu. Gotowy katalog oraz ograniczona rozmiarowo diagnostyka trafiają do procesu rozszerzenia w tle. Problemy z zapisaniem diagnostyki nie anulują zapisu katalogu. W razie niedostępności zapisu panel pobiera aktualny wynik z aktywnej karty i próbuje odzyskać katalog we własnym kontekście. Skróty nie są usuwane, nie dodano uprawnienia unlimitedStorage. Test: `node tests/test_storage.cjs`.

## Przerwanie skanu (0.1.6)
Jeśli Safari utraci fokus lub karta stanie się niewidoczna, skan zostaje przerwany. Przywracanie wcześniej wybranego modelu/poziomu następuje dopiero po powrocie na tę samą aktywną stronę, po chwili bez interakcji. Ukończone modele zachowujemy w pamięci na potrzeby maksymalnie dwóch wznowień. Nie próbujemy przywracać starego modelu w innej rozmowie. Ręczna interakcja z selektorem w czasie oczekującego przywracania anuluje je. Oczekujący stan nie przetrwa przeładowania karty; sprawdź wtedy model ręcznie. Aby przetestować pierwszy pełny skan, odczekaj około 30–60 sekund bez przełączania kart ani otwierania panelu, ponieważ enumeracja zależy od liczby poziomów i responsywności strony. Test: `node tests/test_focus_recovery.cjs`.
