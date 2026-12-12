package com.junalive.demo.service;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import com.junalive.demo.client.DigitrafficClient;
import com.junalive.demo.dto.route.RouteStopDTO;
import com.junalive.demo.dto.route.TrainRouteDTO;
import com.junalive.demo.entity.MandatoryTrain;
import com.junalive.demo.entity.Shift;
import com.junalive.demo.entity.User;
import com.junalive.demo.repository.MandatoryTrainRepository;
import com.junalive.demo.repository.ShiftRepository;
import com.junalive.demo.repository.UserRepository;

import tools.jackson.databind.JsonNode;

@Service
public class TrainRouteService {

    private static final ZoneId HELSINKI = ZoneId.of("Europe/Helsinki");

    private final UserRepository  userRepository;
    private final ShiftRepository shiftRepository;
    private final MandatoryTrainRepository mandatoryTrainRepository;
    private final DigitrafficClient digitraffic;
    private final TrainRouteBuilder routeBuilder;

    public TrainRouteService(UserRepository userRepository,
                             ShiftRepository shiftRepository,
                             MandatoryTrainRepository mandatoryTrainRepository,
                             DigitrafficClient digitraffic,
                             TrainRouteBuilder routeBuilder) {
        this.userRepository = userRepository;
        this.shiftRepository = shiftRepository;
        this.mandatoryTrainRepository = mandatoryTrainRepository;
        this.digitraffic = digitraffic;
        this.routeBuilder = routeBuilder;
    }



    public List<TrainRouteDTO> getMyRoutes(String username) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));

        String station = user.getStationCode();
        if (station == null || station.isBlank()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No station assigned to this account");
        }

        Shift shift = shiftRepository
                .findFirstByStationCodeAndWindowEndAfterOrderByWindowStartAsc(
                        station, LocalDateTime.now(HELSINKI))
                .orElse(null);
        if (shift == null) return List.of();

        return mandatoryTrainRepository.findByShiftId(shift.getId())
                .parallelStream()
                .map(m -> toRoute(m, station))
                .toList();
    }

    private TrainRouteDTO toRoute(MandatoryTrain m, String station) {
        JsonNode train = digitraffic.getTrain(m.getDepartureDate(), m.getTrainCode());
        List<RouteStopDTO> route = train == null ? List.of() : routeBuilder.build(train, station, 6);
        return new TrainRouteDTO(m.getTrainCode(), m.getTrainLine(), !route.isEmpty(), route);
    }
}
